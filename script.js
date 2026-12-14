(() => {
  const canvas = document.createElement('canvas');
  document.body.prepend(canvas);
  const ctx = canvas.getContext('2d');

  // 畫面與流沙網格參數
  const CELL_SIZE = 4;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let cols = 0;
  let rows = 0;
  let grid = [];
  let heightMap = []; // 紀錄每個 X 欄位的最高沙面 Y 座標

  // 互動與環境狀態
  let currentMode = 'mix';
  let phLevel = 7.2;
  let temperature = 22;
  let brushScale = 3;      // 1 ~ 5
  let resonanceEnergy = 0.15; // 點擊累積的螢光活性 (0.05 ~ 1.0)
  let pointer = { x: width / 2, y: height / 3, isDown: false, vx: 0, vy: 0, lastX: 0, lastY: 0 };
  let frameTick = 0;

  // 生態系統陣列
  const floraList = [];
  const spores = [];
  const ripples = [];
  const glowMotes = [];
  const sunRays = [];

  // 色盤 (HSL 基底，隨時間與 pH 平滑過渡)
  // 回傳當下沙粒顏色與淡螢光點綴色
  function getMorandiSandColor(tickOffset = 0) {
    const wave = Math.sin((frameTick + tickOffset) * 0.012);
    const subWave = Math.cos((frameTick + tickOffset) * 0.005);

    let baseHue;
    if (phLevel < 7.0) {
      const t = (phLevel - 4.0) / 3.0;
      baseHue = (348 + t * 160 + wave * 22) % 360;
    } else {
      const t = (phLevel - 7.0) / 3.0; // 0 ~ 1
      baseHue = 150 + t * 50 + wave * 24;
    }

    const sat = 20 + subWave * 9 + (Math.random() * 6 - 3);
    const light = 64 + wave * 14 + (Math.random() * 6 - 3);


    if (Math.random() < 0.035 + resonanceEnergy * 0.05) {
      const glowHue = (baseHue + 25) % 360;
      return `hsl(${glowHue.toFixed(1)}, 68%, 85%)`;
    }

    return `hsl(${baseHue.toFixed(1)}, ${sat.toFixed(1)}%, ${light.toFixed(1)}%)`;
  }


  function getFloraPalette() {
    // 根據當下 pH 值提供主色與淡螢光點綴色
    if (phLevel < 6.2) {
      const mainHues = [342, 355, 18, 285, 325];
      const glowHues = [38, 330, 165];
      const h = mainHues[Math.floor(Math.random() * mainHues.length)] + (Math.random() * 14 - 7);
      const gh = glowHues[Math.floor(Math.random() * glowHues.length)];
      return {
        baseHue: h,
        baseSat: 26 + Math.random() * 14,
        baseLight: 62 + Math.random() * 14,
        glowHue: gh,
        glowSat: 72,
        glowLight: 84
      };
    } else if (phLevel <= 8.2) {

      const mainHues = [152, 168, 188, 38, 345];
      const glowHues = [164, 182, 52];
      const h = mainHues[Math.floor(Math.random() * mainHues.length)] + (Math.random() * 14 - 7);
      const gh = glowHues[Math.floor(Math.random() * glowHues.length)];
      return {
        baseHue: h,
        baseSat: 24 + Math.random() * 14,
        baseLight: 60 + Math.random() * 15,
        glowHue: gh,
        glowSat: 75,
        glowLight: 85
      };
    } else {

      const mainHues = [185, 202, 220, 255, 170];
      const glowHues = [178, 195, 280];
      const h = mainHues[Math.floor(Math.random() * mainHues.length)] + (Math.random() * 14 - 7);
      const gh = glowHues[Math.floor(Math.random() * glowHues.length)];
      return {
        baseHue: h,
        baseSat: 28 + Math.random() * 15,
        baseLight: 64 + Math.random() * 14,
        glowHue: gh,
        glowSat: 80,
        glowLight: 86
      };
    }
  }

  // 初始化淺海天光與浮游微粒
  function initAtmosphere() {
    sunRays.length = 0;
    const rayCount = 7;
    for (let i = 0; i < rayCount; i++) {
      sunRays.push({
        xRatio: 0.08 + (i / rayCount) * 0.85 + (Math.random() * 0.06 - 0.03),
        width: 70 + Math.random() * 130,
        angle: 0.14 + Math.random() * 0.08,
        speed: 0.004 + Math.random() * 0.006,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.045 + Math.random() * 0.045
      });
    }

    glowMotes.length = 0;
    for (let i = 0; i < 65; i++) {
      glowMotes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 1.2 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 0.25,
        vy: -0.15 - Math.random() * 0.35,
        phase: Math.random() * Math.PI * 2,
        isNeon: Math.random() < 0.45
      });
    }
  }

  // 初始化或調整視窗大小時重建流沙網格
  function initGrid(preserveSand = false) {
    const newCols = Math.ceil(width / CELL_SIZE);
    const newRows = Math.ceil(height / CELL_SIZE);
    const newGrid = new Array(newCols * newRows).fill(null);
    const newHeightMap = new Array(newCols).fill(newRows);

    if (preserveSand && grid.length > 0) {
      const minCols = Math.min(cols, newCols);
      const rowOffset = newRows - rows;
      for (let y = 0; y < rows; y++) {
        const ny = y + rowOffset;
        if (ny >= 0 && ny < newRows) {
          for (let x = 0; x < minCols; x++) {
            const val = grid[y * cols + x];
            if (val) {
              newGrid[ny * newCols + x] = val;
              if (ny < newHeightMap[x]) newHeightMap[x] = ny;
            }
          }
        }
      }
    }

    cols = newCols;
    rows = newRows;
    grid = newGrid;
    heightMap = newHeightMap;


    if (!preserveSand) {
      seedInitialSeabed();
    }
  }

  function seedInitialSeabed() {
    const baseSandLayers = [
      { amp: 18, freq: 0.007, offset: 0, colorShift: 0 },
      { amp: 12, freq: 0.013, offset: 2.1, colorShift: 120 },
      { amp: 8, freq: 0.022, offset: 4.5, colorShift: 260 }
    ];

    for (let x = 0; x < cols; x++) {
      let totalH = 14;
      for (const layer of baseSandLayers) {
        totalH += Math.sin(x * layer.freq + layer.offset) * (layer.amp / CELL_SIZE);
      }
      const topRow = Math.max(rows - Math.floor(totalH), rows - 36);
      heightMap[x] = topRow;

      for (let y = topRow; y < rows; y++) {
        const depthRatio = (y - topRow) / (rows - topRow + 1);
        grid[y * cols + x] = getMorandiSandColor(x * 0.5 + depthRatio * 180);
      }
    }

    // 預先播種 6 株優雅的原生菌絲與珊瑚
    const sampleSpots = [0.18, 0.31, 0.46, 0.58, 0.72, 0.84];
    sampleSpots.forEach((ratio, idx) => {
      const gx = Math.floor(cols * ratio);
      const gy = heightMap[gx];
      if (gy && gy < rows - 2) {
        spawnFlora(gx * CELL_SIZE, gy * CELL_SIZE, idx % 4);
      }
    });
  }

  // 產生一株植物 (0: 幻光傘菌, 1: 鹿角珊瑚, 2: 絲絨發光海草/菌絲, 3: 微光晶簇)
  function spawnFlora(x, y, forcedType = null) {
    if (floraList.length > 95) {
      floraList.shift();
    }

    const palette = getFloraPalette();
    const r = Math.random();
    const type = forcedType !== null
      ? forcedType
      : (r < 0.32 ? 0 : r < 0.64 ? 1 : r < 0.86 ? 2 : 3);

    const maxScale = 0.75 + Math.random() * 0.65;
    const flora = {
      x,
      y,
      type,
      palette,
      growth: 0.02,          // 0.0 -> 1.0 縮時生長進度
      targetGrowth: 1.0,
      growthSpeed: (0.0025 + Math.random() * 0.003) * maxScale,
      scale: maxScale,
      swayPhase: Math.random() * Math.PI * 2,
      swaySpeed: 0.018 + Math.random() * 0.015,
      swayAmp: 0,
      glowBoost: 0.2,
      seed: Math.random() * 1000,
      branches: [],
      tendrils: [],
      crystals: []
    };

    if (type === 0) {
      //傘菌 (一叢 1~3 朵高低錯落的蘑菇)
      const count = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        flora.branches.push({
          angleOffset: (i - (count - 1) / 2) * (0.28 + Math.random() * 0.15),
          height: (42 + Math.random() * 48) * maxScale * (i === 0 ? 1 : 0.75),
          capRadius: (14 + Math.random() * 16) * maxScale * (i === 0 ? 1 : 0.78),
          curve: (Math.random() - 0.5) * 22
        });
      }
    } else if (type === 1) {
      //鹿角珊瑚 (遞迴生成分岔樹枝)
      const buildBranch = (depth, maxDepth, len, angle) => {
        if (depth > maxDepth) return null;
        const node = {
          len,
          angle,
          thickness: Math.max(1.8, (maxDepth - depth + 1) * 2.1 * maxScale),
          children: []
        };
        if (depth < maxDepth) {
          const subCount = depth === 0 ? 2 : (Math.random() < 0.65 ? 2 : 1);
          for (let i = 0; i < subCount; i++) {
            const spread = subCount === 2 ? (i === 0 ? -1 : 1) * (0.26 + Math.random() * 0.22) : (Math.random() - 0.5) * 0.3;
            const child = buildBranch(
              depth + 1,
              maxDepth,
              len * (0.72 + Math.random() * 0.14),
              angle + spread
            );
            if (child) node.children.push(child);
          }
        }
        return node;
      };
      flora.rootBranch = buildBranch(0, 3 + (Math.random() < 0.4 ? 1 : 0), (26 + Math.random() * 14) * maxScale, -Math.PI / 2 + (Math.random() - 0.5) * 0.25);
    } else if (type === 2) {
      //發光菌絲/海草 (多根擺動的發光細絲)
      const strandCount = 4 + Math.floor(Math.random() * 5);
      for (let i = 0; i < strandCount; i++) {
        flora.tendrils.push({
          xOffset: (i - strandCount / 2) * 4.5,
          height: (45 + Math.random() * 60) * maxScale,
          freq: 0.8 + Math.random() * 0.6,
          phaseOffset: i * 0.7 + Math.random()
        });
      }
    } else if (type === 3) {
      //淺海微光半透明晶簇
      const shardCount = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < shardCount; i++) {
        flora.crystals.push({
          angle: -Math.PI / 2 + (i - (shardCount - 1) / 2) * 0.28 + (Math.random() - 0.5) * 0.1,
          length: (28 + Math.random() * 38) * maxScale,
          width: (6 + Math.random() * 6) * maxScale
        });
      }
    }

    floraList.push(flora);
  }

  // 物理落沙更新 (學習Thisissand網站的核心原理)
  function updateSandPhysics() {
    for (let y = rows - 2; y >= 0; y--) {
      const leftToRight = (frameTick + y) % 2 === 0;
      for (let i = 0; i < cols; i++) {
        const x = leftToRight ? i : (cols - 1 - i);
        const idx = y * cols + x;
        const cell = grid[idx];
        if (!cell) continue;

        const belowIdx = (y + 1) * cols + x;
        if (!grid[belowIdx]) {
          grid[belowIdx] = cell;
          grid[idx] = null;
          if (y + 1 < heightMap[x]) heightMap[x] = y + 1;
          if (y === heightMap[x]) heightMap[x] = y + 1;
          continue;
        }

        const dir1 = Math.random() < 0.5 ? -1 : 1;
        const dir2 = -dir1;
        const x1 = x + dir1;
        const x2 = x + dir2;

        if (x1 >= 0 && x1 < cols && !grid[(y + 1) * cols + x1]) {
          grid[(y + 1) * cols + x1] = cell;
          grid[idx] = null;
          if (y + 1 < heightMap[x1]) heightMap[x1] = y + 1;
        } else if (x2 >= 0 && x2 < cols && !grid[(y + 1) * cols + x2]) {
          grid[(y + 1) * cols + x2] = cell;
          grid[idx] = null;
          if (y + 1 < heightMap[x2]) heightMap[x2] = y + 1;
        } else {

          if (y < heightMap[x]) heightMap[x] = y;
        }
      }
    }
  }

  // 滑鼠按住時傾瀉流沙與孢子
  function emitFromPointer() {
    if (!pointer.isDown || currentMode === 'ripple') return;

    const gx = Math.floor(pointer.x / CELL_SIZE);
    const gy = Math.floor(pointer.y / CELL_SIZE);
    const count = brushScale * 5;
    const spread = brushScale * 3.5;

    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = Math.random() * spread;
      const sx = Math.floor(gx + Math.cos(angle) * radius);
      const sy = Math.floor(gy + Math.sin(angle) * radius);

      if (sx >= 1 && sx < cols - 1 && sy >= 1 && sy < rows - 1) {
        if (!grid[sy * cols + sx]) {
          grid[sy * cols + sx] = getMorandiSandColor(i * 2);
        }
      }
    }


    if (currentMode === 'mix' && frameTick % 4 === 0 && spores.length < 40) {
      spores.push({
        x: pointer.x + (Math.random() - 0.5) * 28,
        y: pointer.y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 0.6,
        vy: 0.9 + Math.random() * 0.9,
        palette: getFloraPalette()
      });
    }
  }

  // 孢子接觸沙丘表面即生根發芽
  function updateSpores() {
    for (let i = spores.length - 1; i >= 0; i--) {
      const sp = spores[i];
      sp.x += sp.vx + Math.sin(frameTick * 0.05 + i) * 0.25;
      sp.y += sp.vy;

      const gx = Math.floor(sp.x / CELL_SIZE);
      const gy = Math.floor(sp.y / CELL_SIZE);

      if (gx < 1 || gx >= cols - 1 || gy >= rows - 1) {
        spores.splice(i, 1);
        continue;
      }

      // 碰到沙面或海底即刻萌發植物
      if (grid[gy * cols + gx] || gy >= rows - 3) {
        // 檢查附近是否太擁擠
        let tooClose = false;
        for (const f of floraList) {
          if (Math.hypot(f.x - sp.x, f.y - sp.y) < 22) {
            tooClose = true;
            break;
          }
        }
        if (!tooClose) {
          spawnFlora(sp.x, gy * CELL_SIZE);
        }
        spores.splice(i, 1);
      }
    }
  }

  // 淺海背景
  function drawShallowSeaBackground() {
    // 隨 pH 微調淺海水的底色
    let topColor, midColor, botColor;
    if (phLevel < 6.2) {

      topColor = '#dfd5d8';
      midColor = '#b3aeb8';
      botColor = '#7d7b8a';
    } else if (phLevel <= 8.2) {

      topColor = '#d2dedc';
      midColor = '#9fb5b8';
      botColor = '#698087';
    } else {

      topColor = '#d4e2e6';
      midColor = '#9cb8c4';
      botColor = '#648191';
    }

    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, topColor);
    grad.addColorStop(0.55, midColor);
    grad.addColorStop(1, botColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    for (const ray of sunRays) {
      const sway = Math.sin(frameTick * ray.speed + ray.phase) * 35;
      const startX = width * ray.xRatio + sway;
      const endX = startX + height * Math.tan(ray.angle);

      const rayGrad = ctx.createLinearGradient(startX, 0, endX, height * 0.85);
      rayGrad.addColorStop(0, `rgba(255, 253, 248, ${ray.alpha * 1.6})`);
      rayGrad.addColorStop(0.5, `rgba(230, 248, 244, ${ray.alpha * 0.7})`);
      rayGrad.addColorStop(1, 'rgba(230, 248, 244, 0)');

      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(startX - ray.width / 2, 0);
      ctx.lineTo(startX + ray.width / 2, 0);
      ctx.lineTo(endX + ray.width * 1.4, height * 0.85);
      ctx.lineTo(endX - ray.width * 0.6, height * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 流沙地質
  function drawSand() {
    for (let y = 0; y < rows; y++) {
      const rowOffset = y * cols;
      for (let x = 0; x < cols; x++) {
        const color = grid[rowOffset + x];
        if (color) {
          ctx.fillStyle = color;
          ctx.fillRect(x * CELL_SIZE, y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
        }
      }
    }
  }

  // ================= 像素繪圖輔助工具 (與流沙共享 CELL_SIZE 網格) =================
  function putPx(x, y, color) {
    const gx = Math.floor(x / CELL_SIZE) * CELL_SIZE;
    const gy = Math.floor(y / CELL_SIZE) * CELL_SIZE;
    ctx.fillStyle = color;
    ctx.fillRect(gx, gy, CELL_SIZE, CELL_SIZE);
  }

  // 繪製階梯狀像素線段 (Bresenham 網格步進)
  function drawPxLine(x0, y0, x1, y1, color, thicknessCells = 1) {
    const gx0 = Math.floor(x0 / CELL_SIZE);
    const gy0 = Math.floor(y0 / CELL_SIZE);
    const gx1 = Math.floor(x1 / CELL_SIZE);
    const gy1 = Math.floor(y1 / CELL_SIZE);

    const dx = Math.abs(gx1 - gx0);
    const dy = Math.abs(gy1 - gy0);
    const steps = Math.max(dx, dy, 1);

    ctx.fillStyle = color;
    const half = Math.floor((thicknessCells - 1) / 2);

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const cx = Math.round(gx0 + (gx1 - gx0) * t);
      const cy = Math.round(gy0 + (gy1 - gy0) * t);
      ctx.fillRect(
        (cx - half) * CELL_SIZE,
        (cy - half) * CELL_SIZE,
        thicknessCells * CELL_SIZE,
        thicknessCells * CELL_SIZE
      );
    }
  }


  function drawPxGlowNode(x, y, coreColor, haloColor, sizeLevel = 1) {
    const gx = Math.floor(x / CELL_SIZE) * CELL_SIZE;
    const gy = Math.floor(y / CELL_SIZE) * CELL_SIZE;

    // 外圍淡螢光像素十字暈
    ctx.fillStyle = haloColor;
    ctx.fillRect(gx - CELL_SIZE, gy, CELL_SIZE * 3, CELL_SIZE);
    ctx.fillRect(gx, gy - CELL_SIZE, CELL_SIZE, CELL_SIZE * 3);
    if (sizeLevel >= 2) {
      ctx.fillRect(gx - CELL_SIZE, gy - CELL_SIZE, CELL_SIZE * 3, CELL_SIZE * 3);
      ctx.fillRect(gx - CELL_SIZE * 2, gy, CELL_SIZE * 5, CELL_SIZE);
      ctx.fillRect(gx, gy - CELL_SIZE * 2, CELL_SIZE, CELL_SIZE * 5);
    }

    ctx.fillStyle = coreColor;
    ctx.fillRect(gx, gy, CELL_SIZE, CELL_SIZE);
  }

  // 繪製並更新所有像素珊瑚、像素傘菌、像素菌絲與像素晶簇
  function drawAndUpdateFlora() {
    // 溫度影響生長速度與搖擺速度 
    const tempFactor = 0.4 + ((temperature - 10) / 26) * 1.45;

    for (const f of floraList) {

      if (f.growth < f.targetGrowth) {
        f.growth = Math.min(f.targetGrowth, f.growth + f.growthSpeed * tempFactor);
      }

      // 隨時間衰減點擊激發的額外搖擺與強光
      f.swayAmp *= 0.96;
      f.glowBoost *= 0.975;

      const totalSway =
        Math.sin(frameTick * f.swaySpeed * tempFactor + f.swayPhase) * (0.06 * tempFactor) +
        Math.sin(frameTick * 0.14 + f.seed) * f.swayAmp;


      const glowIntensity = Math.min(1, 0.25 + resonanceEnergy * 0.55 + f.glowBoost * 0.6);
      const haloRadius = (34 + f.glowBoost * 32) * f.scale * f.growth;

      ctx.save();
      const haloGrad = ctx.createRadialGradient(
        f.x, f.y - 22 * f.growth, 2,
        f.x, f.y - 22 * f.growth, Math.max(8, haloRadius)
      );
      haloGrad.addColorStop(0, `hsla(${f.palette.glowHue}, ${f.palette.glowSat}%, ${f.palette.glowLight}%, ${0.28 * glowIntensity})`);
      haloGrad.addColorStop(1, `hsla(${f.palette.glowHue}, ${f.palette.glowSat}%, ${f.palette.glowLight}%, 0)`);
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(f.x, f.y - 22 * f.growth, Math.max(8, haloRadius), 0, Math.PI * 2);
      ctx.fill();

      if (f.type === 0) {
        drawMushroomCluster(f, totalSway, glowIntensity);
      } else if (f.type === 1) {
        drawCoralTree(f, totalSway, glowIntensity);
      } else if (f.type === 2) {
        drawSeaTendrils(f, totalSway, glowIntensity);
      } else if (f.type === 3) {
        drawCrystalCluster(f, totalSway, glowIntensity);
      }

      ctx.restore();
    }
  }

  // 0: 繪製傘菌
  function drawMushroomCluster(f, sway, glowIntensity) {
    const { baseHue, baseSat, baseLight, glowHue, glowSat, glowLight } = f.palette;
    const g = f.growth;

    const stemColor = `hsl(${baseHue}, ${Math.max(8, baseSat - 8)}%, ${Math.min(88, baseLight + 15)}%)`;
    const stemShadow = `hsl(${baseHue}, ${baseSat}%, ${Math.max(30, baseLight - 2)}%)`;
    const capMain = `hsl(${baseHue}, ${baseSat + 4}%, ${baseLight}%)`;
    const capDark = `hsl(${baseHue}, ${baseSat + 6}%, ${Math.max(28, baseLight - 12)}%)`;
    const capLight = `hsl(${baseHue}, ${baseSat + 2}%, ${Math.min(86, baseLight + 10)}%)`;
    const gillGlow = `hsla(${glowHue}, ${glowSat}%, ${glowLight}%, ${0.65 + glowIntensity * 0.35})`;
    const spotGlow = `hsla(${glowHue}, 90%, 92%, ${0.75 + glowIntensity * 0.25})`;

    for (const m of f.branches) {
      const h = m.height * g;
      const capR = m.capRadius * g;
      const topX = f.x + Math.sin(m.angleOffset + sway * 1.3) * h + m.curve * g * 0.3;
      const topY = f.y - Math.cos(m.angleOffset + sway * 0.6) * h;
      const ctrlX = f.x + m.curve * g;
      const ctrlY = f.y - h * 0.5;

      // 1) 繪製像素菌柄
      const steps = Math.max(6, Math.ceil(h / (CELL_SIZE * 0.8)));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const invT = 1 - t;
        const px = invT * invT * f.x + 2 * invT * t * ctrlX + t * t * topX;
        const py = invT * invT * f.y + 2 * invT * t * ctrlY + t * t * topY;
        putPx(px, py, stemColor);
        if (f.scale * g > 0.55) {
          putPx(px + CELL_SIZE, py, stemShadow);
        }
      }

      // 2) 繪製像素蘑菇傘蓋
      const radiusCells = Math.max(2, Math.round(capR / CELL_SIZE));
      const heightCells = Math.max(2, Math.round(radiusCells * 0.75));
      const cx = Math.floor(topX / CELL_SIZE);
      const cy = Math.floor(topY / CELL_SIZE);

      // 傘底
      ctx.fillStyle = gillGlow;
      for (let dx = -radiusCells + 1; dx <= radiusCells - 1; dx++) {
        ctx.fillRect((cx + dx) * CELL_SIZE, (cy + 1) * CELL_SIZE, CELL_SIZE, CELL_SIZE);
      }

      // 逐層向上堆疊像素傘蓋
      for (let dy = 0; dy <= heightCells; dy++) {
        const rowRatio = dy / (heightCells + 0.4);
        const rowHalfWidth = Math.max(
          1,
          Math.round(radiusCells * Math.sqrt(Math.max(0, 1 - rowRatio * rowRatio)))
        );

        for (let dx = -rowHalfWidth; dx <= rowHalfWidth; dx++) {
          const gx = (cx + dx) * CELL_SIZE;
          const gy = (cy - dy) * CELL_SIZE;

          // 判斷
          const isGlowSpot =
            (dy === Math.floor(heightCells * 0.45) && Math.abs(dx) === Math.max(1, Math.floor(rowHalfWidth * 0.55))) ||
            (dy === heightCells && dx === 0);

          if (isGlowSpot) {
            ctx.fillStyle = spotGlow;
          } else if (dy >= heightCells - 1 || dx < -rowHalfWidth * 0.35) {
            ctx.fillStyle = capLight;
          } else if (dx > rowHalfWidth * 0.45 || dy === 0) {
            ctx.fillStyle = capDark;
          } else {
            ctx.fillStyle = capMain;
          }

          ctx.fillRect(gx, gy, CELL_SIZE, CELL_SIZE);
        }
      }
    }
  }

  // 1: 繪製鹿角珊瑚
  function drawCoralTree(f, sway, glowIntensity) {
    const { baseHue, baseSat, baseLight, glowHue, glowSat, glowLight } = f.palette;
    const g = f.growth;

    const coreGlow = `hsla(${glowHue}, 92%, 92%, ${0.85 + glowIntensity * 0.15})`;
    const haloGlow = `hsla(${glowHue}, ${glowSat}%, ${glowLight}%, ${0.42 + glowIntensity * 0.4})`;

    const renderNode = (node, startX, startY, depth) => {
      if (!node) return;
      const depthProgress = Math.max(0, Math.min(1, g * 1.4 - depth * 0.18));
      if (depthProgress <= 0) return;

      const curAngle = node.angle + sway * (0.5 + depth * 0.35);
      const len = node.len * depthProgress;
      const endX = startX + Math.cos(curAngle) * len;
      const endY = startY + Math.sin(curAngle) * len;

      const branchColor = `hsl(${baseHue + depth * 5}, ${baseSat}%, ${baseLight + depth * 3}%)`;
      const thicknessCells = depth === 0 && f.scale * g > 0.75 ? 2 : 1;

      // 以階梯像素方塊繪製珊瑚分枝
      drawPxLine(startX, startY, endX, endY, branchColor, thicknessCells);

      // 分枝末梢
      if (node.children.length === 0 || depthProgress < 0.95) {
        drawPxGlowNode(endX, endY, coreGlow, haloGlow, glowIntensity > 0.65 ? 2 : 1);
      }

      for (const child of node.children) {
        renderNode(child, endX, endY, depth + 1);
      }
    };

    renderNode(f.rootBranch, f.x, f.y, 0);
  }

  // 2: 繪製發光菌絲與孢子囊
  function drawSeaTendrils(f, sway, glowIntensity) {
    const { baseHue, baseSat, baseLight, glowHue, glowSat, glowLight } = f.palette;
    const g = f.growth;

    const baseColor = `hsl(${baseHue}, ${baseSat}%, ${Math.max(30, baseLight - 6)}%)`;
    const midColor = `hsl(${baseHue}, ${baseSat + 8}%, ${Math.min(85, baseLight + 8)}%)`;
    const tipGlow = `hsla(${glowHue}, ${glowSat}%, ${glowLight}%, 0.92)`;
    const coreGlow = `hsla(${glowHue}, 95%, 94%, 0.98)`;
    const haloGlow = `hsla(${glowHue}, ${glowSat}%, ${glowLight}%, ${0.45 + glowIntensity * 0.4})`;

    for (const t of f.tendrils) {
      const h = t.height * g;
      const startX = f.x + t.xOffset;
      const startY = f.y;
      const wave1 = Math.sin(frameTick * 0.025 * t.freq + t.phaseOffset) * 14 * g + sway * 35;
      const wave2 = Math.cos(frameTick * 0.02 * t.freq + t.phaseOffset) * 10 * g + sway * 20;

      const ctrl1X = startX + wave2;
      const ctrl1Y = startY - h * 0.35;
      const ctrl2X = startX - wave2 * 0.6;
      const ctrl2Y = startY - h * 0.7;
      const tipX = startX + wave1;
      const tipY = startY - h;

      // 搖曳的像素方塊
      const steps = Math.max(8, Math.ceil(h / (CELL_SIZE * 0.85)));
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const invU = 1 - u;
        const px =
          invU * invU * invU * startX +
          3 * invU * invU * u * ctrl1X +
          3 * invU * u * u * ctrl2X +
          u * u * u * tipX;
        const py =
          invU * invU * invU * startY +
          3 * invU * invU * u * ctrl1Y +
          3 * invU * u * u * ctrl2Y +
          u * u * u * tipY;

        const segColor = u < 0.45 ? baseColor : u < 0.82 ? midColor : tipGlow;
        putPx(px, py, segColor);
      }

      // 頂端像素
      drawPxGlowNode(tipX, tipY, coreGlow, haloGlow, 1);
    }
  }

  // 3: 繪製半透明晶簇
  function drawCrystalCluster(f, sway, glowIntensity) {
    const { baseHue, baseSat, baseLight, glowHue, glowSat, glowLight } = f.palette;
    const g = f.growth;

    const bodyColor = `hsla(${baseHue}, ${baseSat + 8}%, ${baseLight + 4}%, 0.86)`;
    const edgeLight = `hsla(${glowHue}, ${glowSat}%, ${glowLight}%, ${0.78 + glowIntensity * 0.22})`;
    const shadowColor = `hsla(${baseHue}, ${baseSat}%, ${Math.max(25, baseLight - 12)}%, 0.85)`;

    for (const c of f.crystals) {
      const angle = c.angle + sway * 0.25;
      const len = c.length * g;
      const steps = Math.max(4, Math.ceil(len / (CELL_SIZE * 0.85)));
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const perpX = -sinA * CELL_SIZE;
      const perpY = cosA * CELL_SIZE;

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const cx = f.x + cosA * (len * t);
        const cy = f.y + sinA * (len * t);

        putPx(cx, cy, t > 0.72 ? edgeLight : bodyColor);

        // 晶柱兩側寬度
        if (t < 0.78 && f.scale * g > 0.55) {
          putPx(cx - perpX, cy - perpY, edgeLight);
          putPx(cx + perpX, cy + perpY, shadowColor);
        }
      }
    }
  }

  // 繪製正在飄落的像素孢子水中浮游像素微粒
  function drawSporesAndMotes() {

    for (const sp of spores) {
      const core = `hsla(${sp.palette.glowHue}, 90%, 92%, 0.95)`;
      const halo = `hsla(${sp.palette.glowHue}, 75%, 85%, 0.45)`;
      drawPxGlowNode(sp.x, sp.y, core, halo, 1);
    }

    const tempSpeed = 0.5 + ((temperature - 10) / 26) * 1.4;
    for (const m of glowMotes) {
      m.x += m.vx * tempSpeed + Math.sin(frameTick * 0.02 + m.phase) * 0.2;
      m.y += m.vy * tempSpeed;
      if (m.y < -10) {
        m.y = height + 10;
        m.x = Math.random() * width;
      }
      if (m.x < -10) m.x = width + 10;
      if (m.x > width + 10) m.x = -10;

      const alpha = 0.25 + (Math.sin(frameTick * 0.04 + m.phase) * 0.5 + 0.5) * (0.35 + resonanceEnergy * 0.4);
      const gx = Math.floor(m.x / CELL_SIZE) * CELL_SIZE;
      const gy = Math.floor(m.y / CELL_SIZE) * CELL_SIZE;

      if (m.isNeon) {
        const hue = phLevel < 6.2 ? 340 : (phLevel <= 8.2 ? 164 : 188);
        ctx.fillStyle = `hsla(${hue}, 78%, 86%, ${alpha})`;
      } else {
        ctx.fillStyle = `rgba(248, 246, 240, ${alpha * 0.75})`;
      }
      ctx.fillRect(gx, gy, CELL_SIZE, CELL_SIZE);
    }
  }

  // 繪製並更新滑鼠點擊產生的共振水波紋
  function drawAndUpdateRipples() {
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i];
      rp.r += rp.speed;
      rp.alpha *= 0.96;

      // 波紋掃過植物時，觸發植物搖擺、變換螢光色
      for (const f of floraList) {
        const dist = Math.hypot(f.x - rp.x, (f.y - 20) - rp.y);
        if (Math.abs(dist - rp.r) < 18) {
          f.swayAmp = Math.min(0.45, f.swayAmp + 0.09);
          f.glowBoost = Math.min(1.2, f.glowBoost + 0.35);
          // 隨點擊波紋and螢光色相
          f.palette.glowHue = (f.palette.glowHue + 12) % 360;
        }
      }

      // 繪製擴散水波紋圓環
      const ringSteps = Math.max(24, Math.floor(rp.r * 0.55));
      ctx.fillStyle = `hsla(${rp.hue}, 70%, 86%, ${rp.alpha})`;
      for (let s = 0; s < ringSteps; s++) {
        const theta = (s / ringSteps) * Math.PI * 2;
        const px = Math.floor((rp.x + Math.cos(theta) * rp.r) / CELL_SIZE) * CELL_SIZE;
        const py = Math.floor((rp.y + Math.sin(theta) * rp.r) / CELL_SIZE) * CELL_SIZE;
        ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
      }

      if (rp.r > 24) {
        const innerR = rp.r * 0.7;
        const innerSteps = Math.max(16, Math.floor(innerR * 0.4));
        ctx.fillStyle = `hsla(${rp.hue}, 60%, 92%, ${rp.alpha * 0.45})`;
        for (let s = 0; s < innerSteps; s++) {
          const theta = (s / innerSteps) * Math.PI * 2;
          const px = Math.floor((rp.x + Math.cos(theta) * innerR) / CELL_SIZE) * CELL_SIZE;
          const py = Math.floor((rp.y + Math.sin(theta) * innerR) / CELL_SIZE) * CELL_SIZE;
          ctx.fillRect(px, py, CELL_SIZE, CELL_SIZE);
        }
      }

      if (rp.alpha < 0.02 || rp.r > rp.maxR) {
        ripples.splice(i, 1);
      }
    }
  }

  // 觸發一次點擊水波共振
  function triggerClickResonance(x, y) {
    const hue = phLevel < 6.2 ? 345 : (phLevel <= 8.2 ? 165 : 190);
    ripples.push({
      x,
      y,
      r: 4,
      maxR: 260 + resonanceEnergy * 160,
      speed: 4.2,
      alpha: 0.75,
      hue: hue + (Math.random() * 30 - 15)
    });

    // 點擊共振能量條
    resonanceEnergy = Math.min(1.0, resonanceEnergy + 0.12);
    updateResonanceUI();

    // 若點擊位置靠近沙床，也額外催生一株新物種並讓全體加速生長
    const gx = Math.floor(x / CELL_SIZE);
    if (gx >= 0 && gx < cols) {
      const sandY = heightMap[gx] * CELL_SIZE;
      if (Math.abs(y - sandY) < 90) {
        spawnFlora(x, Math.min(height - 6, sandY));
      }
    }

    for (let i = 0; i < 6; i++) {
      glowMotes.push({
        x: x + (Math.random() - 0.5) * 24,
        y: y + (Math.random() - 0.5) * 24,
        r: 1.8 + Math.random() * 2.2,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.6 - Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2,
        isNeon: true
      });
    }
    if (glowMotes.length > 110) glowMotes.splice(0, 6);

    playChimeNote(x, y);
  }

  function updateResonanceUI() {
    const pct = Math.round(resonanceEnergy * 100);
    document.getElementById('resonanceValue').textContent = `${pct}%`;
    document.getElementById('resonanceFill').style.width = `${pct}%`;
  }

  // Web Audio API 合成療癒淺海白噪音與清脆水滴風鈴聲
  let audioCtx = null;
  let isSoundOn = false;
  let noiseGain = null;

  function toggleAmbientSound() {
    const btn = document.getElementById('soundBtn');
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      // 建立柔和淺海波浪濾波白噪音
      const bufferSize = audioCtx.sampleRate * 3;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = audioCtx.createBufferSource();
      whiteNoise.buffer = buffer;
      whiteNoise.loop = true;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;

      noiseGain = audioCtx.createGain();
      noiseGain.gain.value = 0.04;

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(audioCtx.destination);
      whiteNoise.start();
      isSoundOn = true;
    } else {
      isSoundOn = !isSoundOn;
      noiseGain.gain.setTargetAtTime(isSoundOn ? 0.04 : 0, audioCtx.currentTime, 0.2);
    }

    btn.textContent = isSoundOn ? '🔊 淺海白噪音: 開' : '🔇 淺海白噪音: 關';
  }

  function playChimeNote(x, y) {
    if (!isSoundOn || !audioCtx) return;
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99];
    const idx = Math.floor((1 - y / height) * (scale.length - 1));
    const freq = scale[Math.max(0, Math.min(scale.length - 1, idx))];

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);

    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, audioCtx.currentTime + 1.4);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 1.45);
  }

  // 動畫主迴圈
  function animate() {
    frameTick++;


    if (resonanceEnergy > 0.12 && frameTick % 6 === 0) {
      resonanceEnergy = Math.max(0.12, resonanceEnergy - 0.004);
      updateResonanceUI();
    }

    emitFromPointer();
    updateSandPhysics();
    updateSpores();

    drawShallowSeaBackground();
    drawSand();
    drawAndUpdateFlora();
    drawSporesAndMotes();
    drawAndUpdateRipples();

    requestAnimationFrame(animate);
  }

  // 事件綁定
  window.addEventListener('resize', () => {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
    initAtmosphere();
    initGrid(true);
  });

  canvas.addEventListener('pointerdown', (e) => {
    pointer.isDown = true;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    triggerClickResonance(e.clientX, e.clientY);
  });

  window.addEventListener('pointermove', (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
  });

  window.addEventListener('pointerup', () => {
    pointer.isDown = false;
  });

  // 控制面板 UI
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      currentMode = btn.dataset.mode;
    });
  });

  const phSlider = document.getElementById('phSlider');
  const phValue = document.getElementById('phValue');
  const tempSlider = document.getElementById('tempSlider');
  const tempValue = document.getElementById('tempValue');
  const brushSlider = document.getElementById('brushSlider');
  const brushValue = document.getElementById('brushValue');
  const titleInput = document.getElementById('titleInput');
  const displayTitle = document.getElementById('displayTitle');
  const displayMeta = document.getElementById('displayMeta');

  function updateWatermarkMeta() {
    let phLabel = '鼠尾草綠';
    if (phLevel < 5.5) phLabel = '煙燻玫瑰粉';
    else if (phLevel < 6.5) phLabel = '晨霧紫灰';
    else if (phLevel <= 8.2) phLabel = '鼠尾草綠';
    else phLabel = '極光青瓷藍';

    let tempLabel = '舒緩生長';
    if (temperature < 16) tempLabel = '靜謐微光';
    else if (temperature > 28) tempLabel = '蓬勃盛放';

    phValue.textContent = `pH ${phLevel.toFixed(1)} ${phLabel}`;
    tempValue.textContent = `${temperature}°C ${tempLabel}`;
    displayMeta.textContent = `pH ${phLevel.toFixed(1)} ${phLabel} ｜ ${temperature}°C ${tempLabel} ｜ 拖曳撒沙・點擊喚醒微光`;
  }

  phSlider.addEventListener('input', (e) => {
    phLevel = parseFloat(e.target.value);
    updateWatermarkMeta();
    // 同步轉換現有植物的色系
    for (const f of floraList) {
      const newPal = getFloraPalette();
      f.palette.baseHue = newPal.baseHue;
      f.palette.glowHue = newPal.glowHue;
      f.glowBoost = 0.45;
    }
  });

  tempSlider.addEventListener('input', (e) => {
    temperature = parseInt(e.target.value, 10);
    updateWatermarkMeta();
  });

  brushSlider.addEventListener('input', (e) => {
    brushScale = parseInt(e.target.value, 10);
    const labels = ['極細微塵', '輕柔細沙', '適中流沙', '豐沛沙瀑', '傾盆沙海'];
    brushValue.textContent = labels[brushScale - 1];
  });

  titleInput.addEventListener('input', (e) => {
    displayTitle.textContent = e.target.value.trim();
  });

  document.getElementById('soundBtn').addEventListener('click', toggleAmbientSound);

  document.getElementById('clearBtn').addEventListener('click', () => {
    floraList.length = 0;
    spores.length = 0;
    ripples.length = 0;
    initGrid(false);
  });

  // 收起與展開面板
  const controlPanel = document.getElementById('controlPanel');
  const openPanelBtn = document.getElementById('openPanelBtn');
  document.getElementById('collapseBtn').addEventListener('click', () => {
    controlPanel.classList.add('collapsed');
    openPanelBtn.classList.add('visible');
  });
  openPanelBtn.addEventListener('click', () => {
    controlPanel.classList.remove('collapsed');
    openPanelBtn.classList.remove('visible');
  });

  // 封存淺海明信片 (把畫布連同標題浮水印合成PNG下載)
  document.getElementById('snapshotBtn').addEventListener('click', () => {
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = width;
    exportCanvas.height = height;
    const eCtx = exportCanvas.getContext('2d');

    // 複製主畫面
    eCtx.drawImage(canvas, 0, 0);

    eCtx.save();
    eCtx.textAlign = 'right';
    const rightX = width - 36;
    const customName = displayTitle.textContent.trim();
    let metaY = 44;

    if (customName) {
      eCtx.fillStyle = 'rgba(47, 62, 66, 0.88)';
      eCtx.font = '600 22px "Noto Serif TC", serif';
      eCtx.fillText(customName, rightX, 46);
      metaY = 72;
    }

    eCtx.fillStyle = 'rgba(79, 98, 104, 0.82)';
    eCtx.font = '400 13px "Noto Sans TC", sans-serif';
    const dateStr = new Date().toLocaleDateString('zh-TW');
    eCtx.fillText(`${displayMeta.textContent.split('｜').slice(0, 2).join('｜')} ｜ 培育日期 ${dateStr}`, rightX, metaY);
    eCtx.restore();

    const link = document.createElement('a');
    const filePrefix = customName ? customName.replace(/\s+/g, '_') : '微光淺海';
    link.download = `${filePrefix}_淺海標本.png`;
    link.href = exportCanvas.toDataURL('image/png');
    link.click();
  });

  // 啟動初始化
  canvas.width = width;
  canvas.height = height;
  initAtmosphere();
  initGrid(false);
  updateWatermarkMeta();
  animate();
})();
