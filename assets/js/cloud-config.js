/* =========================================================
   BIOSTAT class sync configuration
   =========================================================
   After deploying google-apps-script/Code.gs as a Web App,
   paste its /exec URL below and redeploy the site. Every
   student device then reads datasets from the same sheet.

   Example:
     endpoint: 'https://script.google.com/macros/s/AKfy.../exec'

   writeKey is optional: only set it here if you do NOT want
   faculty devices to enter the key in the dashboard. Prefer
   entering the key once under Faculty > Class sync instead,
   so it is never committed to the repository.
   ========================================================= */

window.BPS_CLOUD = {
  endpoint: 'https://script.google.com/macros/s/AKfycbwJ7aJ07Zp72wKliFFpvIA8Zb448oNrWrt44Dn1fiQOpChWIDlGXVqevYTOQYQJ94ax/exec',
  writeKey: ''
};
