using System.Buffers.Binary;
using System.Buffers.Text;
using PdfSharp.Pdf;
using PdfSharp.Pdf.IO;
using SkiaSharp;

public static class KycValidation
{
    public const int MaxBytes = 5 * 1024 * 1024;
    private const long MaxPixels = 24_000_000;

    // KYC needs static pages only. Inspect parsed PDF names, including nested
    // dictionaries and objects read from compressed streams.
    private static readonly HashSet<string> BlockedNames = new(StringComparer.Ordinal) {
        "/JS", "/JavaScript", "/AA", "/Launch", "/EmbeddedFiles", "/EmbeddedFile",
        "/Filespec", "/RichMedia", "/XFA", "/AcroForm", "/SubmitForm", "/ImportData",
        "/GoToR", "/GoToE", "/URI", "/Movie", "/Sound", "/Rendition", "/3D"
    };

    public static bool IsValid(byte[] bytes, string ext)
    {
        if (ext == ".pdf") return IsStaticPdf(bytes);
        bool png = ext == ".png";
        if (!(png ? HasPngContainer(bytes) : HasJpegContainer(bytes))) return false;

        using var input = new MemoryStream(bytes, writable: false);
        using var codec = SKCodec.Create(input);
        if (codec == null || codec.EncodedFormat != (png ? SKEncodedImageFormat.Png : SKEncodedImageFormat.Jpeg)) return false;
        var info = codec.Info;
        if (info.Width <= 0 || info.Height <= 0 || (long)info.Width * info.Height > MaxPixels) return false;
        using var bitmap = new SKBitmap(info.Width, info.Height, SKColorType.Rgba8888, SKAlphaType.Premul);
        return codec.GetPixels(bitmap.Info, bitmap.GetPixels()) == SKCodecResult.Success;
    }

    private static bool HasJpegContainer(ReadOnlySpan<byte> data)
    {
        if (!data.StartsWith((ReadOnlySpan<byte>)[0xff, 0xd8, 0xff])) return false;
        int pos = 2;
        bool scan = false;
        while (pos < data.Length)
        {
            if (scan)
            {
                int offset = data[pos..].IndexOf((byte)0xff);
                if (offset < 0) return false;
                pos += offset;
            }
            if (data[pos] != 0xff) return false;
            while (pos < data.Length && data[pos] == 0xff) pos++;
            if (pos == data.Length) return false;
            byte marker = data[pos++];
            // Within compressed scan data, zero escapes a literal FF and D0-D7 are restart markers.
            if (scan && (marker == 0 || marker is >= 0xd0 and <= 0xd7)) continue;
            if (marker == 0xd9) return pos == data.Length;
            if (pos + 2 > data.Length) return false;
            int length = BinaryPrimitives.ReadUInt16BigEndian(data[pos..]);
            if (length < 2 || length > data.Length - pos) return false;
            pos += length;
            scan = marker == 0xda;
        }
        return false;
    }

    private static bool HasPngContainer(ReadOnlySpan<byte> bytes)
    {
        if (!bytes.StartsWith((ReadOnlySpan<byte>)[137, 80, 78, 71, 13, 10, 26, 10])) return false;
        var chunks = bytes[8..];
        while (chunks.Length >= 12)
        {
            uint length = BinaryPrimitives.ReadUInt32BigEndian(chunks);
            if (length > chunks.Length - 12) return false;
            var type = chunks.Slice(4, 4);
            int crcOffset = 8 + (int)length;
            uint crc = uint.MaxValue;
            foreach (byte value in chunks[4..crcOffset])
                crc = CrcTable[(byte)(crc ^ value)] ^ (crc >> 8);
            if (~crc != BinaryPrimitives.ReadUInt32BigEndian(chunks[crcOffset..])) return false;
            if (type.SequenceEqual("IEND"u8)) return length == 0 && chunks.Length == 12;
            if (type.SequenceEqual("acTL"u8)) return false;
            chunks = chunks[((int)length + 12)..];
        }
        return false;
    }

    private static readonly uint[] CrcTable = MakePngCrcTable();
    private static uint[] MakePngCrcTable()
    {
        var table = new uint[256];
        for (uint index = 0; index < table.Length; index++)
        {
            uint crc = index;
            for (int bit = 0; bit < 8; bit++)
                crc = (crc & 1) == 0 ? crc >> 1 : (crc >> 1) ^ 0xedb88320u;
            table[index] = crc;
        }
        return table;
    }

    private static bool IsStaticPdf(byte[] bytes)
    {
        ReadOnlySpan<byte> data = bytes;
        if (!data.StartsWith("%PDF-"u8)) return false;
        while (!data.IsEmpty && data[^1] is 9 or 10 or 12 or 13 or 32) data = data[..^1];
        if (!data.EndsWith("%%EOF"u8)) return false;
        int marker = data.LastIndexOf("startxref"u8);
        if (marker < 0) return false;
        var offsetText = data[(marker + 9)..^5].Trim((ReadOnlySpan<byte>)[9, 10, 12, 13, 32]);
        if (!Utf8Parser.TryParse(offsetText, out int offset, out int consumed) ||
            consumed != offsetText.Length || offset <= 0 || offset >= marker) return false;
        try
        {
            using var input = new MemoryStream(bytes, writable: false);
            using var pdf = PdfReader.Open(input, PdfDocumentOpenMode.Import);
            return !pdf.SecuritySettings.IsEncrypted && pdf.PageCount > 0 &&
                pdf.Internals.GetAllObjects().All(obj => IsStaticObject(obj, 0));
        }
        // The reader can report malformed input with several exception types.
        // Never return parser diagnostics or document contents to the client.
        catch (Exception ex) when (ex is not OutOfMemoryException) { return false; }
    }

    private static bool IsStaticObject(PdfItem? item, int depth)
    {
        if (item == null || depth > 64) return false;
        return item switch
        {
            PdfDictionary dict => dict.Elements.All(entry => !BlockedNames.Contains(entry.Key) &&
                IsStaticObject(entry.Value, depth + 1)),
            PdfArray array => array.Elements.All(child => IsStaticObject(child, depth + 1)),
            PdfName name => !BlockedNames.Contains(name.Value),
            PdfNameObject name => !BlockedNames.Contains(name.Value),
            _ => true // Indirect references are visited separately by GetAllObjects().
        };
    }
}
