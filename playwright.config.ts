import {defineConfig,devices} from "@playwright/test";
export default defineConfig({
 testDir:"./tests/browser",
 fullyParallel:false,
 workers:1,
 retries:0,
 timeout:45000,
 use:{baseURL:"http://127.0.0.1:3100",trace:"retain-on-failure"},
 projects:[{name:"desktop",use:{...devices["Desktop Chrome"]}},{name:"mobile-webkit",use:{...devices["iPhone 13"]}}],
 webServer:{command:"npm run start -- --hostname 127.0.0.1 --port 3100",url:"http://127.0.0.1:3100/ingressos",reuseExistingServer:false,timeout:120000}
});
