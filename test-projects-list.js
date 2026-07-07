const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    console.log('1. Login as demo user...');
    await page.goto('http://localhost:3003/login');
    await page.waitForLoadState('networkidle');

    await page.click('button:has-text("Continue as Demo User")');
    await page.waitForTimeout(3000);

    console.log('2. Current URL:', page.url());

    if (page.url().includes('/projects')) {
      console.log('✅ On projects page');

      // Check for project cards
      const bodyText = await page.locator('body').textContent();
      if (bodyText.includes('GaoPulse Demo Project') || bodyText.includes('My First Project')) {
        console.log('✅ Projects are visible!');

        // Click on first project
        console.log('3. Clicking on first project...');
        const projectLink = page.locator('a[href*="/projects/"]').first();
        await projectLink.click();
        await page.waitForTimeout(2000);

        console.log('4. Project detail URL:', page.url());
        await page.screenshot({ path: '/tmp/project-detail.png', fullPage: true });
        console.log('Screenshot saved to /tmp/project-detail.png');
      } else {
        console.log('No projects found. Body text:', bodyText.substring(0, 500));
      }
    }

    await page.waitForTimeout(3000);
  } catch (error) {
    console.error('Error:', error.message);
    await page.screenshot({ path: '/tmp/error.png' });
  } finally {
    await browser.close();
  }
})();
