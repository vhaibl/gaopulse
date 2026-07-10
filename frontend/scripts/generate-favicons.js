const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const publicDir = path.join(__dirname, '../public');
const svgPath = path.join(publicDir, 'favicon.svg');

async function generateFavicons() {
  try {
    console.log('Generating favicons...');

    // Read SVG
    const svgBuffer = fs.readFileSync(svgPath);

    // Generate PNG sizes
    await sharp(svgBuffer)
      .resize(16, 16)
      .png()
      .toFile(path.join(publicDir, 'favicon-16x16.png'));
    console.log('✓ Generated favicon-16x16.png');

    await sharp(svgBuffer)
      .resize(32, 32)
      .png()
      .toFile(path.join(publicDir, 'favicon-32x32.png'));
    console.log('✓ Generated favicon-32x32.png');

    await sharp(svgBuffer)
      .resize(180, 180)
      .png()
      .toFile(path.join(publicDir, 'apple-touch-icon.png'));
    console.log('✓ Generated apple-touch-icon.png');

    // Generate favicon.ico (using 32x32 as base)
    const png32Buffer = await sharp(svgBuffer)
      .resize(32, 32)
      .png()
      .toBuffer();

    fs.writeFileSync(path.join(publicDir, 'favicon.ico'), png32Buffer);
    console.log('✓ Generated favicon.ico');

    console.log('\nAll favicons generated successfully!');
  } catch (error) {
    console.error('Error generating favicons:', error);
    process.exit(1);
  }
}

generateFavicons();
