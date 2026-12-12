# Health Care Store

A modern Arabic storefront for medical, scientific, and laboratory supplies.

## Features
- Responsive Arabic landing page
- Product categories:
  - الرعاية الصحية
  - الكليات العلمية
  - معامل التحاليل الطبية
- Search functionality
- Shopping cart with quantity controls
- WhatsApp order submission
- Mobile-friendly layout
- Professional modern design

## Project Structure
- `index.html`
- `style.css`
- `script.js`
- `admin.html` — لوحة إدارة المنتجات
- `admin.js` — ربط لوحة الإدارة بواجهة GitHub
- `products.json` — ملف المنتجات الذي تنشئه لوحة الإدارة عند أول نشر

## How to Run
1. Download or clone the project.
2. Open `index.html` in your browser.
3. No build step is required.

## Managing Store Products
1. Open `admin.html` from the deployed site or run the project from a local web server.
2. Create a GitHub fine-grained personal access token with **Contents: Read and write** permission for this repository only.
3. Enter the token in the admin page and choose **حفظ الإعدادات وتحميل المنتجات**. The first load imports the current Google Sheets products if `products.json` has not been published yet.
4. Add, edit, or remove products, then choose **حفظ ونشر المنتجات**. The storefront reads the published `products.json`; until the first publish it continues to use the Google Sheets source.

The token is stored in this browser's local storage. Do not use a token with access to other repositories. GitHub Pages updates can take a short time to appear after publishing.

## WhatsApp Order Setup
Open `script.js` and update this line with your business WhatsApp number:

```javascript
const WHATSAPP_NUMBER = "966500000000";
```

Replace it with your actual WhatsApp number, for example:
```javascript
const WHATSAPP_NUMBER = "966512345678";
```

## Demo
This project is designed to work as a static front-end store and can be deployed to:
- GitHub Pages
- Netlify
- Vercel
- Any static hosting service

## Notes
The website uses:
- HTML
- CSS
- JavaScript
- No external backend required for the demo version

## License
This project is for educational/demo use.
