// Isolated UI checks. These fixtures exercise the React screens without an API process.
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
const web = await preview({ preview: { host: "127.0.0.1", port: 5193, strictPort: true } });
let browser;
try {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  let role;
  const products = ["Savings Account","Credit Card","Personal Loan"].map((name,i)=>({id:i+1,name}));
  const ticket = { id:1, subject:"Credit card update", customer:"Taylor Demo", created:new Date().toISOString(), messages:[] };
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname.slice(5);
    if(path==="profile" && !role) return route.fulfill({status:401});
    const fixtures = {
      profile: {role,displayName:"Taylor Demo",email:"taylor@example.test",city:"Demo City"},
      products, applications:[], notifications:[], tickets:[ticket],
      "tickets/1/analysis":{source:"Local rules",summary:"Status question",reply:"I will review your request.",sentiment:"Neutral",action:"Check the status."}
    };
    if(!(path in fixtures)) throw Error("Unexpected fixture request: "+path);
    return route.fulfill({json:fixtures[path]});
  });
  const button = name => page.getByRole("button",{name,exact:true});
  await page.goto("http://127.0.0.1:5193");
  await button("Create an account").click();
  await expect(page.getByLabel("Display name")).toBeVisible();
  role="Customer";
  await page.reload();
  await button("Apply for Credit Card").click();
  await expect(page.getByLabel("Purpose of application")).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  for(const name of ["Overview","Applications","Notifications","Support tickets","Profile"]){
    await button(name).click();
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error(name+" overflows mobile width");
  }
  role="Agent";
  await page.reload();
  await button("Support tickets").click();
  await button("Analyze ticket").click();
  await expect(page.getByText("Offline demo · Local rules")).toBeVisible();
  await button("Use suggested response").click();
  await expect(page.getByLabel("Your reviewed reply")).toHaveValue("I will review your request.");
  await page.getByLabel("Your reviewed reply").fill("Human edit");
  await expect(button("Send reply")).toBeEnabled();
  if(errors.length)throw Error(errors.join("\n"));
  console.log("PASS Edge UI with fixtures: registration, customer navigation, product form, mobile width and agent draft editing.");
} finally {
  await browser?.close();
  await new Promise(resolve=>web.httpServer.close(resolve));
}

