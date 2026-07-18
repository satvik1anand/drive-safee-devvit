const fs = require('fs');
const { PNG } = require('pngjs');

const data = fs.readFileSync('public/assets/game elements.png'); // Wait, assets are probably in public/assets or dist/assets. Let's check public.
const png = PNG.sync.read(data);

const { width, height, data: pixels } = png;
console.log(`Image size: ${width}x${height}`);

// We'll find bounding boxes of opaque regions using flood fill.
const visited = new Uint8Array(width * height);
const boxes = [];

function getAlpha(x, y) {
  if (x < 0 || x >= width || y < 0 || y >= height) return 0;
  return pixels[(y * width + x) * 4 + 3];
}

for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const idx = y * width + x;
    if (!visited[idx] && getAlpha(x, y) > 0) {
      // Flood fill to find bounding box
      const queue = [[x, y]];
      visited[idx] = 1;
      let minX = x, maxX = x, minY = y, maxY = y;

      while (queue.length > 0) {
        const [cx, cy] = queue.pop();
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [
          [cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1],
          // diagonals just in case
          [cx - 1, cy - 1], [cx + 1, cy - 1], [cx - 1, cy + 1], [cx + 1, cy + 1]
        ];

        for (const [nx, ny] of neighbors) {
          if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
            const nidx = ny * width + nx;
            if (!visited[nidx] && getAlpha(nx, ny) > 0) {
              visited[nidx] = 1;
              queue.push([nx, ny]);
            }
          }
        }
      }
      
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      // Filter out tiny noise
      if (w > 10 && h > 10) {
        boxes.push({ x: minX, y: minY, w, h });
      }
    }
  }
}

console.log('Bounding boxes found:');
boxes.sort((a, b) => a.x - b.x || a.y - b.y).forEach((b, i) => {
  console.log(`Box ${i}: x=${b.x}, y=${b.y}, w=${b.w}, h=${b.h}`);
});
