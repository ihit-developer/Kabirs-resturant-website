# Kabir's Restaurant — Full Stack Food Ordering Website

Modern, dark-themed, responsive restaurant website with online ordering, built with HTML5, CSS3, Bootstrap 5, JavaScript, Node.js, Express.js, and MongoDB.

## Folder Structure
```
kabirs-restaurant/
├── public/                  # Frontend
│   ├── index.html
│   ├── css/style.css
│   ├── js/script.js         # Cart, filters, search, animations
│   ├── js/menu-data.js      # Fallback menu data
│   └── images/              # Logo, about image, etc.
├── server/                  # Backend
│   ├── server.js            # Express app entry point
│   ├── config/
│   │   ├── db.js            # MongoDB connection
│   │   └── seed.js          # Seeds menu items into DB
│   ├── models/
│   │   ├── MenuItem.js
│   │   └── Order.js
│   └── routes/
│       ├── menuRoutes.js
│       └── orderRoutes.js
├── .env
├── package.json
└── README.md
```

## Setup & Run

1. Install dependencies:
   ```
   npm install
   ```

2. Configure `.env` (default already set):
   ```
   PORT=5000
   MONGO_URI=mongodb://localhost:27017/kabirs_restaurant
   ```

3. Make sure MongoDB is running locally (or use MongoDB Atlas — update `MONGO_URI`).

4. Seed the menu database:
   ```
   npm run seed
   ```

5. Start the server:
   ```
   npm start
   ```
   or for development with auto-restart:
   ```
   npm run dev
   ```

6. Open the site:
   ```
   http://localhost:5000
   ```

## API Endpoints

### Menu
- `GET /api/menu` — Get all menu items (query: `?category=BBQ&search=burger`)
- `GET /api/menu/:id` — Get single item
- `POST /api/menu` — Add item (admin)
- `PUT /api/menu/:id` — Update item (admin)
- `DELETE /api/menu/:id` — Delete item (admin)

### Orders
- `POST /api/orders` — Place an order
- `GET /api/orders` — Get all orders (admin)
- `GET /api/orders/:id` — Get single order
- `PUT /api/orders/:id/status` — Update order status (admin)

## Notes
- If MongoDB/backend is unavailable, the frontend automatically falls back to static menu data (`js/menu-data.js`) so the site still works.
- Cart is persisted in `localStorage`.
- Replace placeholder images in `/public/images/` (logo.png, about.jpg) with real branding for production.
