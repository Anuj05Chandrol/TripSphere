// @vitest-environment jsdom
import React from "react";
import { cleanup,fireEvent,render,screen,waitFor } from "@testing-library/react";
import { QueryClient,QueryClientProvider } from "@tanstack/react-query";
import { afterEach,expect,it,vi } from "vitest";
import Help from "../app/help/page";
import Home from "../app/page";
import Login from "../app/login/page";
import { api,money } from "../app/providers";

vi.mock("next/link",()=>({default:({href,children}:{href:string;children:React.ReactNode})=><a href={href}>{children}</a>}));
vi.mock("next/navigation",()=>({useRouter:()=>({push:vi.fn()})}));
Object.assign(globalThis,{React});
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it("offers an accessible path from help to booking management",()=>{
  render(<Help/>);
  expect(screen.getByRole("heading",{name:"Help with your trip"})).toBeTruthy();
  expect(screen.getByRole("link",{name:"Open workspace"}).getAttribute("href")).toBe("/dashboard");
});

it("validates login before sending an incomplete password to the API",async()=>{
  const request=vi.fn();
  vi.stubGlobal("fetch",request);
  render(<Login/>);
  fireEvent.change(screen.getByLabelText("Email"),{target:{value:"traveler@tripsphere.test"}});
  fireEvent.change(screen.getByLabelText("Password"),{target:{value:"short"}});
  fireEvent.click(screen.getByRole("button",{name:/^Sign in$/}));
  expect((await screen.findByRole("alert")).textContent).toContain("Enter at least 10 characters");
  expect(request).not.toHaveBeenCalled();
});

it("queries the catalog with explicit filters and shows empty search results",async()=>{
  HTMLElement.prototype.scrollIntoView=vi.fn();
  const request=vi.fn(async (url:string)=>{
    const rows=url.includes("/destinations")?[{id:1,name:"Lisbon",country:"Portugal",property_count:1}]:
      url.includes("q=Lisbon")?[]:[{id:1,name:"Demo stay",destination:"Lisbon",country:"Portugal",nightly_cents:12000,amenities:["Wi-Fi"],rating:"4.8"}];
    return Response.json(rows);
  });
  vi.stubGlobal("fetch",request);
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><Home/></QueryClientProvider>);
  expect(await screen.findByRole("link",{name:/^Demo stay$/})).toBeTruthy();
  fireEvent.change(screen.getByPlaceholderText("Where to?"),{target:{value:"Lisbon"}});
  fireEvent.click(screen.getByRole("button",{name:"Find stays"}));
  expect(await screen.findByText(/No stays match/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Amenities"),{target:{value:"Pool"}});
  await waitFor(()=>expect(request.mock.calls.some(([url])=>url.includes("q=Lisbon")&&url.includes("amenity=Pool"))).toBe(true));
  client.clear();
});

it("surfaces a safe API validation message and formats USD cents",async()=>{
  vi.stubGlobal("fetch",vi.fn(async ()=>Response.json({fields:[{message:"Check the dates"}]},{status:422})));
  await expect(api("/holds")).rejects.toThrow("Check the dates");
  expect(money(12000)).toBe("$120");
  expect(money(26880)).toBe("$268.80");
});
