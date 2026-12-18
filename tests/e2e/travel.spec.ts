import { expect,test } from "@playwright/test";
import type { Page } from "@playwright/test";

async function signIn(page:Page,account:string){
  await page.goto("/login");
  await page.getByRole("textbox",{name:"Email"}).fill(account+"@tripsphere.test");
  await page.getByLabel("Password",{exact:true}).fill(process.env.DEMO_PASSWORD??"TripSphere-Demo-2026!");
  await page.locator("form").getByRole("button",{name:"Sign in",exact:true}).click();
}
test("searches the catalog and opens a property",async({page},info)=>{
  if(process.env.TRIPSPHERE_RECORD==="1") await page.context().tracing.start({screenshots:true,snapshots:true});
  await page.goto("/");
  await expect(page.getByRole("heading",{name:"Places to explore"})).toBeVisible();
  await expect(page.getByRole("button",{name:"Portugal Lisbon"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-01/screenshots/home-${info.project.name}.png`,fullPage:true});
  await page.getByPlaceholder("Where to?").fill("Lisbon");
  await page.getByRole("button",{name:"Find stays"}).click();
  await expect(page.getByRole("heading",{name:"Stays in Lisbon"})).toBeVisible();
  await page.getByRole("link",{name:"View The Alfama House"}).click();
  await expect(page.getByRole("heading",{name:"Compare rooms"})).toBeVisible();
  await page.getByRole("button",{name:"View availability calendar"}).click();
  await expect(page.getByRole("table",{name:/Available rooms per night/})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-01/screenshots/details-${info.project.name}.png`,fullPage:true});
  const body=await page.locator("body").evaluate(node=>({viewport:innerWidth,width:node.scrollWidth}));
  expect(body.width).toBeLessThanOrEqual(body.viewport);
  if(process.env.TRIPSPHERE_RECORD==="1") await page.context().tracing.stop({
    path:`evidence/assessment-01/recordings/public-catalog-${info.project.name}.zip`,
  });
});
test("signs in as property manager and loads workspace",async({page},info)=>{
  await signIn(page,"manager");
  await expect(page.getByRole("heading",{name:"Property workspace"})).toBeVisible();
  await page.getByRole("button",{name:"Properties",exact:true}).click();
  await expect(page.getByRole("cell",{name:"The Alfama House"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-01/screenshots/manager-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Inventory",exact:true}).click();
  await page.getByLabel("Room type ID").fill("1");
  await page.getByRole("button",{name:"Load inventory"}).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.screenshot({path:`evidence/assessment-01/screenshots/inventory-${info.project.name}.png`,fullPage:true});
});

test("traveler holds a room, pays, and receives a cancellation refund",async({page},info)=>{
  await signIn(page,"traveler");
  await expect(page.getByRole("link",{name:"My trips"})).toBeVisible();
  const start=new Date(Date.now()+18*86400000).toISOString().slice(0,10);
  const end=new Date(Date.now()+20*86400000).toISOString().slice(0,10);
  await page.goto(`/properties/1?start=${start}&end=${end}&guests=2`);
  await page.getByRole("button",{name:"Select rate"}).first().click();
  await page.screenshot({path:`evidence/assessment-01/screenshots/checkout-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Hold room and review total"}).click();
  await expect(page.getByRole("button",{name:"Run sandbox payment"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-08/screenshots/payment-sandbox-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Run sandbox payment"}).click();
  await expect(page.getByRole("heading",{name:"Booking confirmed"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-12/screenshots/confirmation-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Cancel reservation"}).click();
  await page.getByRole("button",{name:"Confirm cancellation"}).click();
  await expect(page.getByText(/Refund confirmed/)).toBeVisible();
  await page.screenshot({path:`evidence/assessment-12/screenshots/refunded-${info.project.name}.png`,fullPage:true});
  await page.getByRole("link",{name:"My trips"}).click();
  await page.getByRole("button",{name:"Notifications"}).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.screenshot({path:`evidence/assessment-01/screenshots/notifications-${info.project.name}.png`,fullPage:true});
});

test("opens support and administration views and live Swagger",async({page},info)=>{
  await signIn(page,"support");
  await expect(page.getByRole("heading",{name:"Booking support"})).toBeVisible();
  await page.getByRole("button",{name:"Booking lookup"}).click();
  await expect(page.getByLabel("Booking reference")).toBeVisible();
  await page.screenshot({path:`evidence/assessment-04/screenshots/support-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Sign out"}).click();
  await expect(page.getByRole("banner").getByRole("link",{name:"Sign in"})).toBeVisible();
  await signIn(page,"admin");
  await expect(page.getByRole("heading",{name:"Platform administration"})).toBeVisible();
  await expect(page.getByText(/API and search readiness/)).toBeVisible();
  await page.screenshot({path:`evidence/assessment-14/screenshots/readiness-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Users",exact:true}).click();
  await expect(page.getByRole("cell",{name:"admin@tripsphere.test"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-04/screenshots/admin-users-${info.project.name}.png`,fullPage:true});
  await page.getByRole("button",{name:"Incidents",exact:true}).click();
  await expect(page.getByRole("heading",{name:"Record incident"})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-15/screenshots/incident-dashboard-${info.project.name}.png`,fullPage:true});
  await page.goto("http://127.0.0.1:4100/api/v1/docs/");
  await expect(page.getByRole("heading",{name:/TripSphere API/})).toBeVisible();
  await page.screenshot({path:`evidence/assessment-13/screenshots/swagger-${info.project.name}.png`});
});
