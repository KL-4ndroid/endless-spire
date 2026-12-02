import {defineConfig,devices} from '@playwright/test';
export default defineConfig({testDir:'./e2e-webkit',outputDir:'test-results-webkit',timeout:60000,use:{...devices['iPhone 13'],browserName:'webkit',baseURL:'http://127.0.0.1:4173'},webServer:{command:'npm run preview --workspaces=false -- --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:30000}});
