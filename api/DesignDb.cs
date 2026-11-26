using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

public class DesignDb : IDesignTimeDbContextFactory<BankDb>
{
    public BankDb CreateDbContext(string[] args) =>
        new(new DbContextOptionsBuilder<BankDb>().UseSqlite("Data Source=design.db").Options);
}
