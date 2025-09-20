const puppeteer = require('puppeteer');

// Replace with your actual Remitano login link
const loginLink = process.env.REMITANO_LOGIN_URL || 'https://remitano.com/my/login/YOUR_LOGIN_TOKEN_HERE';

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ],
  });

  const page = await browser.newPage();

  // Block images, CSS, fonts
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const type = req.resourceType();
    if (type === 'image' || type === 'stylesheet' || type === 'font') {
      req.abort();
    } else {
      req.continue();
    }
  });

  console.log('Navigating to login link...');
  await page.goto(loginLink, { waitUntil: 'networkidle2' });

  try {
    await page.waitForXPath("//div[contains(text(), 'Deposit')]", { timeout: 10000 });
    console.log('Login successful! "Deposit" button found.');
  } catch (error) {
    console.log('Login failed. Going to fallback page...');
    await page.goto('https://remitano.com/my/p2p/btc', { waitUntil: 'networkidle2' });
  }

  const pagesToVisit = [
    'https://remitano.com/my/p2p/btc',
    'https://remitano.com/my/p2p/usdt',
  ];

  const keepAlive = async () => {
    try {
      const url = pagesToVisit[Math.floor(Math.random() * pagesToVisit.length)];
      console.log(`Rotating to: ${url}`);
      await page.goto(url, { waitUntil: 'networkidle2' });
    } catch (err) {
      console.error('Navigation error:', err.message);
    }
  };

  setInterval(keepAlive, 540000); // every 9 minutes
  console.log('Session alive. Rotating pages...');

})();
