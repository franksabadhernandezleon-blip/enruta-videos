// Deterministic lightweight 3D perspective engine for ENRUTA (HyperFrames hf-seek compatible)
// Renders 3D undulating terrain grid, #0F2D37 distance fog, #E05A47 perspective route,
// #FBBF24 pulsing 3D beacon marker, and subtle parallax of assets/logo_mark.png.
(function () {
  window.ENRUTA_ROUTE3D = function initRoute3D(canvasId, opts) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width || 1080;
    const H = canvas.height || 1920;
    const o = Object.assign(
      {
        bg: "#0F2D37",
        gridColor: "38, 118, 138",
        routeColor: "#E05A47",
        beaconColor: "#FBBF24",
        horizonY: 0.44,
        camSpeed: 7.5,
        parallaxLogo: true,
        logoAlpha: 0.11,
        logoScale: 1.0,
        beaconZ: 15.0,
      },
      opts || {}
    );

    let logoImg = null;
    let logoReady = false;
    if (o.parallaxLogo) {
      logoImg = new Image();
      logoImg.src = "assets/logo_mark.png";
      const readyPromise = new Promise((resolve) => {
        logoImg.onload = () => {
          logoReady = true;
          render(lastT);
          resolve();
        };
        logoImg.onerror = () => resolve();
      });
      window.__hf = window.__hf || {};
      window.__hf.buildReady = window.__hf.buildReady || {};
      window.__hf.buildReady["route3d_" + canvasId] = readyPromise;
    }

    let lastT = 0;

    function terrainHeight(x, zWorld) {
      return (
        Math.sin(x * 0.24) * 0.55 +
        Math.cos(zWorld * 0.18) * 0.45 +
        Math.sin((x + zWorld) * 0.14) * 0.35
      );
    }

    function routeCenterX(zWorld) {
      return Math.sin(zWorld * 0.16) * 2.6 + Math.cos(zWorld * 0.08) * 1.1;
    }

    function project(x, y, z, camX, camY) {
      if (z <= 0.35) return null;
      const fov = W * 0.92;
      const px = W * 0.5 + ((x - camX) * fov) / z;
      const py = H * o.horizonY + ((y - camY) * fov) / z;
      return { x: px, y: py, s: fov / z, z: z };
    }

    function render(tSec) {
      const t = typeof tSec === "number" && isFinite(tSec) ? tSec : 0;
      lastT = t;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = o.bg;
      ctx.fillRect(0, 0, W, H);

      const travel = t * o.camSpeed;
      const camX = routeCenterX(travel + 4.0) * 0.45;
      const camY = -2.85 + Math.sin(t * 1.2) * 0.16;

      // Subtle atmospheric glow behind horizon
      const hY = H * o.horizonY;
      const hGrad = ctx.createRadialGradient(W * 0.5, hY, 20, W * 0.5, hY, W * 0.72);
      hGrad.addColorStop(0, "rgba(224, 90, 71, 0.16)");
      hGrad.addColorStop(0.45, "rgba(251, 191, 36, 0.06)");
      hGrad.addColorStop(1, "rgba(15, 45, 55, 0)");
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle 3D parallax of logo_mark.png drifting softly near upper horizon
      if (o.parallaxLogo && logoReady && logoImg) {
        const lw = 340 * o.logoScale;
        const lh = (logoImg.height / logoImg.width) * lw;
        const lx = W * 0.5 - lw * 0.5 - camX * 26 + Math.sin(t * 0.85) * 18;
        const ly = hY - lh * 0.86 + Math.cos(t * 0.7) * 10;
        ctx.save();
        ctx.globalAlpha = o.logoAlpha;
        ctx.drawImage(logoImg, lx, ly, lw, lh);
        ctx.restore();
      }

      // 3D Terrain Grid with #0F2D37 depth fog
      const zMin = 2.0;
      const zMax = 38.0;
      const zStep = 1.5;
      const xCols = 14;
      const xSpan = 1.75;
      const zMod = travel % zStep;

      // Transverse terrain lines (back to front)
      for (let z = zMax; z >= zMin; z -= zStep) {
        const zDepth = z - zMod;
        if (zDepth <= 0.6) continue;
        const zWorld = travel + zDepth;
        const fog = Math.max(0, Math.min(1, 1 - (zDepth - 2) / 34));
        if (fog <= 0.02) continue;

        ctx.beginPath();
        let started = false;
        for (let xi = -xCols; xi <= xCols; xi++) {
          const x = xi * xSpan;
          const y = 1.4 + terrainHeight(x, zWorld) * 0.65;
          const p = project(x, y, zDepth, camX, camY);
          if (!p) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.strokeStyle = `rgba(${o.gridColor}, ${(0.46 * fog).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, 2.4 * fog);
        ctx.stroke();
      }

      // Longitudinal terrain lines
      for (let xi = -xCols; xi <= xCols; xi += 2) {
        const x = xi * xSpan;
        ctx.beginPath();
        let started = false;
        for (let z = zMax; z >= zMin; z -= zStep) {
          const zDepth = z - zMod;
          if (zDepth <= 0.6) continue;
          const zWorld = travel + zDepth;
          const y = 1.4 + terrainHeight(x, zWorld) * 0.65;
          const p = project(x, y, zDepth, camX, camY);
          if (!p) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.strokeStyle = `rgba(${o.gridColor}, 0.24)`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // 3D Route Curve (#E05A47) hugging terrain
      const routePts = [];
      for (let z = 34.0; z >= 1.6; z -= 0.75) {
        const zWorld = travel + z;
        const rx = routeCenterX(zWorld);
        const ry = 1.32 + terrainHeight(rx, zWorld) * 0.55;
        const p = project(rx, ry, z, camX, camY);
        if (p) routePts.push(p);
      }

      if (routePts.length > 2) {
        // Outer route glow
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) ctx.lineTo(routePts[i].x, routePts[i].y);
        ctx.strokeStyle = "rgba(224, 90, 71, 0.34)";
        ctx.lineWidth = 22;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();

        // Core crisp #E05A47 route ribbon
        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) ctx.lineTo(routePts[i].x, routePts[i].y);
        ctx.strokeStyle = o.routeColor;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.restore();
      }

      // 3D Pulsing Beacon Marker (#FBBF24) gliding along the route
      const bz = o.beaconZ;
      const bWorld = travel + bz;
      const bx = routeCenterX(bWorld);
      const by = 1.25 + terrainHeight(bx, bWorld) * 0.55;
      const bp = project(bx, by, bz, camX, camY);
      if (bp) {
        const pulse = (t * 1.4) % 1;
        for (let r = 0; r < 2; r++) {
          const rp = (pulse + r * 0.5) % 1;
          const rad = (20 + rp * 76) * (bp.s / 95);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(bp.x, bp.y, rad * 1.45, rad * 0.52, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.88 * (1 - rp)).toFixed(3)})`;
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.restore();
        }
        // Vertical light stem + floating 3D diamond pin
        const stemTop = project(bx, by - 1.55, bz, camX, camY);
        if (stemTop) {
          ctx.beginPath();
          ctx.moveTo(bp.x, bp.y);
          ctx.lineTo(stemTop.x, stemTop.y);
          ctx.strokeStyle = "rgba(251, 191, 36, 0.72)";
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(stemTop.x, stemTop.y, Math.max(8, 13 * (bp.s / 95)), 0, Math.PI * 2);
          ctx.fillStyle = o.beaconColor;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#08171D";
          ctx.stroke();
        }
      }

      // Distance horizon fog band (#0F2D37) blending sky cleanly into terrain
      const fogBand = ctx.createLinearGradient(0, hY - 60, 0, hY + 260);
      fogBand.addColorStop(0, "rgba(15, 45, 55, 0.92)");
      fogBand.addColorStop(0.28, "rgba(15, 45, 55, 0.72)");
      fogBand.addColorStop(1, "rgba(15, 45, 55, 0)");
      ctx.fillStyle = fogBand;
      ctx.fillRect(0, hY - 60, W, 320);
    }

    window.addEventListener("hf-seek", (e) => {
      if (e && e.detail && typeof e.detail.time === "number") {
        render(e.detail.time);
      }
    });

    render(0);
    return { render };
  };
})();
