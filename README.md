# Sweet Crumbs | Online Bakery Shop

A mobile-first online bakery app built as a **Mobile Application Design Project**. It turns the wireframes and wireflow into a working app: landing page, login, shop, checkout, order tracking, and an admin dashboard.

It uses plain Node.js and vanilla HTML/CSS/JS, with **no dependencies and no `npm install`**.

## Features

- **Splash screen** that auto-redirects after about 3 seconds
- **Landing page** with a hero, highlights, customer favorites, how it works, and call-to-action buttons
- **Login** for admin and user roles
- **Shop** with a hero carousel, category tabs (Cakes, Bread, Pastries, Cookies), favorites, share, quick view, and add to bag
- **Checkout** with quantity controls, delivery details, payment method (Visa, Mastercard, PayPal, GCash, COD), and server-side totals
- **My Orders** for logged-in users
- **Order tracking** by order number (public, shows no personal data)
- **Admin dashboard** with orders, revenue, in-progress count, newsletter subscribers, and order status updates
- **Newsletter** sign-up
- Works as a full-screen app on phones and appears inside a phone frame on desktop

## Demo accounts

| Role  | E-mail              | Password   |
|-------|---------------------|------------|
| Admin | `admin@example.com` | `admin123` |
| User  | `user@example.com`  | `user123`  |

The login screen also has tap-to-fill buttons for both accounts.

| Role  | What they can do |
|-------|------------------|
| Guest | Browse the shop. Placing an order asks them to log in first. |
| User  | Place orders and view them under **Menu > My Orders**. |
| Admin | Opens the **Admin Dashboard** after login, sees all orders, and changes any order's status. |

## Getting started

**Requirements:** [Node.js](https://nodejs.org) 18 or newer.

```bash
node server.js
```

Then open <http://localhost:3000>.

- To use another port: `PORT=8080 node server.js` (on Windows PowerShell: `$env:PORT=8080; node server.js`).
- To try it on your phone, connect to the same Wi-Fi and open `http://<your-computer-IP>:3000`.

## User flow

1. **Splash** (about 3 sec) leads to the **Landing page**.
2. From the landing page, choose **Log in** or **Browse the shop**.
3. **Shop / Dashboard** is one scrolling screen with the hero, best sellers, featured products, perks, and footer.
4. The bag icon or any **Buy Now** button opens **Checkout**.
5. **Place Order** shows a confirmation with the order number. **Continue shopping** returns to the shop.
6. Admins land on the **Admin Dashboard** after logging in.

## Project structure

```
sweet-crumbs/
├── server.js          # Node HTTP server: static files + JSON API + auth
├── package.json
├── README.md
├── data/              # created on first run (orders.json, newsletter.json)
└── public/
    ├── index.html     # all screens
    ├── style.css
    ├── app.js         # front-end logic
    └── images/
```

## API

| Method | Endpoint | Access | Description |
|--------|----------|--------|-------------|
| GET    | `/api/products` | Public | Product catalogue and payment methods |
| POST   | `/api/login` | Public | Log in with `{ email, password }`, returns a token |
| POST   | `/api/logout` | Logged in | End the session |
| GET    | `/api/me` | Logged in | Current user |
| POST   | `/api/orders` | Logged in | Place an order |
| GET    | `/api/orders` | Logged in | Own orders (admin sees all) |
| GET    | `/api/orders/:orderNo` | Public | Track an order (status, items, total only) |
| PATCH  | `/api/orders/:orderNo` | Admin | Update an order's status |
| GET    | `/api/admin/summary` | Admin | Dashboard totals |
| POST   | `/api/newsletter` | Public | Subscribe an e-mail |

Authenticated requests send the header `Authorization: Bearer <token>`.

**Order statuses:** Placed, Preparing, Out for delivery, Delivered, Cancelled.

## Security notes

- Passwords are stored only as salted `scrypt` hashes on the server.
- Login attempts are rate-limited.
- Totals are computed on the server, never trusted from the browser.
- Sessions are kept in memory, so restarting the server logs everyone out.
- The two demo accounts are for coursework only. Change them before any real deployment.

## Data

Orders and newsletter sign-ups are saved as JSON files in `data/`. Delete that folder to reset the app.

## Putting it on GitHub

```bash
git init
git add .
git commit -m "Sweet Crumbs online bakery app"
git branch -M main
git remote add origin https://github.com/<your-username>/sweet-crumbs.git
git push -u origin main
```

The included `.gitignore` keeps the `data/` folder out of the repository.

## Tech

Node.js (built-in `http`, `fs`, `crypto`), HTML5, CSS3, vanilla JavaScript.

## License

MIT
