# Sales Order Monitoring Web App

A simple web app to monitor sales orders across branches, using the Harrisons mock REST API.

**Live demo:** https://weiwei992.github.io/sales-order-monitor/

## Features
- Dashboard: total orders, open/pending, completed/invoiced/delivered, cancelled, total order value
- Order list: order number, customer, branch/site, order date, status, amount
- Search, plus filters for branch/site and status
- Pagination (25 orders per page) with First, Prev, Next and Last buttons
- Loading, empty and error states (with a Retry button)
- Responsive layout for mobile, tablet and desktop

## Tech Stack
HTML, CSS and JavaScript (Fetch API). No framework and no build step.

## Project Files
- `index.html`: page structure
- `style.css`: layout and responsive design
- `app.js`: API calls, dashboard, filters, table and pagination

## How to Run
1. Clone the repository:
   ```
   git clone https://github.com/weiwei992/sales-order-monitor.git
   ```
2. Open the folder.
3. Open `index.html` in your browser, or use the VS Code Live Server extension.

No install is needed.

## API Integration
- Base URL: `https://hiring.harrisons.my/api/mock/sales-orders`
- Auth header: `x-assessment-key`
- `GET /meta` fills the branch and status dropdowns.
- `GET /?page=&pageSize=&q=&site=&status=` returns the orders and a `summary` object.
- The dashboard uses the `summary` object. These totals always cover all orders and do not change with filters. The number of matching orders is shown above the table.
- "Completed / Invoiced / Delivered" is `invoiced_orders` + `delivered_orders`.
- Order date uses `CreatedDateTime1`, shown in Malaysia time.
- Search is debounced (400 ms) to avoid calling the API on every key press.
- Only GET requests are used, because the API is read-only.

## Notes and Limitations
- All order data comes from the API. No data is hard-coded.
- The assessment API key is visible in the frontend code. This is fine for a public test key, but a real system should hide it behind a backend proxy.
- "Total Order Value" comes from the API summary and includes cancelled orders.
- There are no automated tests because of the time limit.
