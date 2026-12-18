import { defineConfig,devices } from "@playwright/test";
export default defineConfig({
  testDir:"./tests/e2e",
  use:{baseURL:"http://127.0.0.1:3000",trace:"off",
    video:process.env.TRIPSPHERE_RECORD==="1"?"on":"off",
    channel:"msedge",launchOptions:{args:["--disable-background-networking","--disable-component-update"]}},
  projects:[{name:"desktop",use:devices["Desktop Edge"]},{name:"mobile",use:{...devices["iPhone 13"],defaultBrowserType:"chromium"}}],
});
