# Sri Krishna Restaurant
Needs Node 18+ and MongoDB (local or Atlas).

    cd server && cp .env.example .env   # edit values
    npm install && npm run seed && npm run dev
    cd ../client && npm install && npm run dev

Site: http://localhost:5173  Admin: http://localhost:5173/admin
Production: `npm run build` in client, `npm start` in server (serves client/dist).

The configured `ADMIN_USER` is seeded as the Super Admin. Set `RICE_MASTER_USER` and `RICE_MASTER_PASSWORD` plus `JUICE_MASTER_USER` and `JUICE_MASTER_PASSWORD` in the server environment to create the separate master logins. After setting these values on an existing deployment, run `npm run seed` from `server` once to update the Super Admin and create the configured master accounts.

Foods assigned to a master are sent only to that master's dashboard and WhatsApp number. The customer menu does not expose the assignment. The Rice Master menu from the Rice and Starters photo and Juice Master menu from the five additional menu photos are imported by running `npm run import:pos-menu` from `server` after deployment. This updates existing sandwich items, renames the existing Omelette entry to Plain Omelette instead of adding duplicates, and assigns any remaining unassigned foods to Juice Master. The server also assigns legacy unassigned foods to Juice Master when it starts. New food images can be added later from the Super Admin Foods page.

Order numbers restart at 1 for each India calendar day and include the date in their unique order ID. Master dashboards group assigned orders by day. Super Admin reports show daily, weekly, and monthly totals, and the Orders page supports date-range review and confirmed deletion.

For the Render web service with `server` as its root directory, use `npm ci && npm run build` as the Build Command and `npm start` as the Start Command. The server build script installs the client dependencies and creates `client/dist` before startup.

For a separate Netlify client deployment, `netlify.toml` configures the `client` base directory, `npm run build`, `dist` publish directory, and SPA fallback. `client/.env.production` sets `VITE_API_URL` to the backend origin; a Netlify environment variable can override it. After deployment, set the backend's `CLIENT_ORIGIN` environment variable to the exact Netlify site URL.

The default seed contains the restaurant menu and local food images. To safely add or refresh those menu entries in an existing database, run `npm run import:pos-menu` from `server`; existing availability settings are preserved.

API: GET /api/menu, /api/offers, /api/settings · POST /api/orders
Admin login: POST /api/admin/login · Super Admin reports: GET /api/admin/reports · Super Admin and master order views: GET /api/admin/orders · Super Admin order deletion: DELETE /api/admin/orders, /api/admin/orders/:id
Super Admin food management: GET|POST /api/admin/foods, PATCH|DELETE /api/admin/foods/:id · Super Admin offer management: GET|POST /api/admin/offers, PATCH|DELETE /api/admin/offers/:id · Super Admin bills: GET /api/orders/:orderId/bill

Offers are matched by mobile number without OTP and applied when the customer books. Each booking is counted automatically unless cancelled; eligible customers can receive one active offer per India calendar day when the current order meets the minimum spend and qualifying-booking count.
Storefront settings include the restaurant logo, contact details, and up to five rotating home-slider slides. Each slide can have separate desktop and mobile images; mobile uses the desktop image when no mobile version is configured.

For Cloudinary image uploads, set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in `server/.env` from the Cloudinary API Keys page, then restart the server. Keep the API secret in the server environment only; never put it in client-side code or commit it.
