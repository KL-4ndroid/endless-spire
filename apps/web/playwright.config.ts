import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./e2e',timeout:60000,use:{browserName:'chromium',baseURL:'http://127.0.0.1:4173',launchOptions:{args:['--enable-unsafe-swiftshader']}},webServer:{command:'npm run preview --workspaces=false -- --port 4173 --strictPort',url:'http://127.0.0.1:4173',reuseExistingServer:false,timeout:30000}});
