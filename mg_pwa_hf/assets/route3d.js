// Deterministic lightweight 3D perspective engine for ENRUTA (HyperFrames hf-seek compatible)
// Supports dark (#0F2D37) and light (#F4F6F5) stages with:
// - 3D undulating terrain grid + atmospheric horizon fog
// - Minimalist 3D extruded city blocks/buildings in #0F2D37
// - Sweeping #FBBF24 3D radar arcs + pulsing 3D route beacon
// - Glowing #E05A47 3D perspective route ribbon
// - Subtle 3D parallax of assets/logo_mark.png and floating UI route cards
(function () {
  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  window.ENRUTA_ROUTE3D = function initRoute3D(canvasId, opts) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const W = canvas.width || 1080;
    const H = canvas.height || 1920;
    const o = Object.assign(
      {
        bg: "#0F2D37",
        lightMode: false,
        gridColor: "38, 118, 138",
        routeColor: "#E05A47",
        beaconColor: "#FBBF24",
        horizonY: 0.52,
        camSpeed: 8.5,
        parallaxLogo: true,
        logoAlpha: 0.12,
        logoScale: 1.0,
        beaconZ: 14.5,
        buildings: true,
        radarArcs: true,
        parallaxCards: true,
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
        Math.sin(x * 0.24) * 0.52 +
        Math.cos(zWorld * 0.18) * 0.42 +
        Math.sin((x + zWorld) * 0.14) * 0.30
      );
    }

    function routeCenterX(zWorld) {
      return Math.sin(zWorld * 0.16) * 2.5 + Math.cos(zWorld * 0.08) * 1.0;
    }

    function project(x, y, z, camX, camY) {
      if (z <= 0.4) return null;
      const fov = W * 0.92;
      return {
        x: W * 0.5 + ((x - camX) * fov) / z,
        y: H * o.horizonY + ((y - camY) * fov) / z,
        s: fov / z,
        z: z,
      };
    }

    function drawBuilding3D(bx, bzDepth, bw, bd, bh, camX, camY, fog) {
      const zWorld = lastT * o.camSpeed + bzDepth;
      const yBase = 1.45 + terrainHeight(bx, zWorld) * 0.5;
      const yTop = yBase - bh;
      const hx = bw * 0.5;
      const hz = bd * 0.5;
      const zNear = bzDepth - hz;
      const zFar = bzDepth + hz;
      if (zNear <= 0.65) return;

      const fbl = project(bx - hx, yBase, zNear, camX, camY);
      const fbr = project(bx + hx, yBase, zNear, camX, camY);
      const ftl = project(bx - hx, yTop, zNear, camX, camY);
      const ftr = project(bx + hx, yTop, zNear, camX, camY);

      const bbl = project(bx - hx, yBase, zFar, camX, camY);
      const bbr = project(bx + hx, yBase, zFar, camX, camY);
      const btl = project(bx - hx, yTop, zFar, camX, camY);
      const btr = project(bx + hx, yTop, zFar, camX, camY);

      if (!fbl || !fbr || !ftl || !ftr || !btl || !btr) return;

      const alphaFill = (o.lightMode ? 0.14 : 0.88) * fog;
      const alphaSide = (o.lightMode ? 0.22 : 0.92) * fog;
      const alphaStroke = (o.lightMode ? 0.24 : 0.55) * fog;

      ctx.save();
      // Side face facing camera center
      if (bx > camX && bbl) {
        ctx.beginPath();
        ctx.moveTo(fbl.x, fbl.y);
        ctx.lineTo(ftl.x, ftl.y);
        ctx.lineTo(btl.x, btl.y);
        ctx.lineTo(bbl.x, bbl.y);
        ctx.closePath();
        ctx.fillStyle = o.lightMode
          ? `rgba(15, 45, 55, ${alphaSide.toFixed(3)})`
          : `rgba(11, 31, 42, ${alphaSide.toFixed(3)})`;
        ctx.fill();
      } else if (bx < camX && bbr) {
        ctx.beginPath();
        ctx.moveTo(fbr.x, fbr.y);
        ctx.lineTo(ftr.x, ftr.y);
        ctx.lineTo(btr.x, btr.y);
        ctx.lineTo(bbr.x, bbr.y);
        ctx.closePath();
        ctx.fillStyle = o.lightMode
          ? `rgba(15, 45, 55, ${alphaSide.toFixed(3)})`
          : `rgba(11, 31, 42, ${alphaSide.toFixed(3)})`;
        ctx.fill();
      }

      // Top roof face
      ctx.beginPath();
      ctx.moveTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(btr.x, btr.y);
      ctx.lineTo(btl.x, btl.y);
      ctx.closePath();
      ctx.fillStyle = o.lightMode
        ? `rgba(15, 45, 55, ${(alphaFill * 0.85).toFixed(3)})`
        : `rgba(21, 59, 72, ${alphaFill.toFixed(3)})`;
      ctx.fill();

      // Front face in #0F2D37
      ctx.beginPath();
      ctx.moveTo(fbl.x, fbl.y);
      ctx.lineTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(fbr.x, fbr.y);
      ctx.closePath();
      ctx.fillStyle = `rgba(15, 45, 55, ${alphaFill.toFixed(3)})`;
      ctx.fill();
      ctx.strokeStyle = o.lightMode
        ? `rgba(15, 45, 55, ${alphaStroke.toFixed(3)})`
        : `rgba(42, 118, 138, ${alphaStroke.toFixed(3)})`;
      ctx.lineWidth = Math.max(1, 1.8 * fog);
      ctx.stroke();
      ctx.restore();
    }

    function drawParallaxCard(px, py, pw, ph, label, accent, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "800 17px Montserrat, Inter, sans-serif";
      const minW = Math.ceil(ctx.measureText(label).width + 58);
      const cardW = Math.max(pw, minW);
      const r = 14;
      ctx.beginPath();
      ctx.roundRect(px, py, cardW, ph, r);
      ctx.fillStyle = o.lightMode ? "rgba(15, 45, 55, 0.88)" : "rgba(8, 23, 29, 0.84)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = accent;
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px + 20, py + ph * 0.5, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#F4F6F5";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px + 36, py + ph * 0.5);
      ctx.restore();
    }

    function render(tSec) {
      const t = typeof tSec === "number" && isFinite(tSec) ? tSec : 0;
      lastT = t;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = o.bg;
      ctx.fillRect(0, 0, W, H);

      const travel = t * o.camSpeed;
      const camX = routeCenterX(travel + 4.0) * 0.45;
      const camY = -2.85 + Math.sin(t * 1.1) * 0.14;
      const hY = H * o.horizonY;

      // Subtle atmospheric glow behind horizon
      const hGrad = ctx.createRadialGradient(W * 0.5, hY, 20, W * 0.5, hY, W * 0.72);
      hGrad.addColorStop(0, o.lightMode ? "rgba(224, 90, 71, 0.10)" : "rgba(224, 90, 71, 0.16)");
      hGrad.addColorStop(0.45, o.lightMode ? "rgba(251, 191, 36, 0.08)" : "rgba(251, 191, 36, 0.07)");
      hGrad.addColorStop(1, o.lightMode ? "rgba(244, 246, 245, 0)" : "rgba(15, 45, 55, 0)");
      ctx.fillStyle = hGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle 3D parallax of logo_mark.png drifting near horizon
      if (o.parallaxLogo && logoReady && logoImg) {
        const lw = 320 * o.logoScale;
        const lh = (logoImg.height / logoImg.width) * lw;
        const lx = W * 0.5 - lw * 0.5 - camX * 26 + Math.sin(t * 0.85) * 18;
        const ly = hY - lh * 0.86 + Math.cos(t * 0.7) * 10;
        ctx.save();
        ctx.globalAlpha = o.logoAlpha;
        ctx.drawImage(logoImg, lx, ly, lw, lh);
        ctx.restore();
      }

      // 3D Terrain Grid with atmospheric fog
      const zMin = 2.0;
      const zMax = 38.0;
      const zStep = 1.5;
      const xCols = 14;
      const xSpan = 1.75;
      const zMod = travel % zStep;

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
        const gAlpha = (o.lightMode ? 0.14 : 0.44) * fog;
        ctx.strokeStyle = o.lightMode
          ? `rgba(15, 45, 55, ${gAlpha.toFixed(3)})`
          : `rgba(${o.gridColor}, ${gAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1.0, 2.2 * fog);
        ctx.stroke();
      }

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
        ctx.strokeStyle = o.lightMode ? "rgba(15, 45, 55, 0.09)" : `rgba(${o.gridColor}, 0.22)`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Minimalist 3D #0F2D37 city blocks/buildings flanking the route (back-to-front)
      if (o.buildings) {
        const cellStep = 4.5;
        const baseIdx = Math.floor(travel / cellStep);
        const items = [];
        for (let idx = baseIdx + 8; idx >= baseIdx + 1; idx--) {
          const zDepth = idx * cellStep - travel;
          if (zDepth < 2.5 || zDepth > 36) continue;
          const fog = Math.max(0, Math.min(1, 1 - (zDepth - 2.5) / 33));
          const rc = routeCenterX(idx * cellStep);

          const hL = 1.6 + hash(idx * 3.1) * 3.4;
          const xL = rc - (4.8 + hash(idx * 7.3) * 4.5);
          items.push({ x: xL, z: zDepth, w: 1.9 + hash(idx * 2.1) * 1.1, d: 1.8, h: hL, fog });

          const hR = 1.6 + hash(idx * 5.7) * 3.4;
          const xR = rc + (4.8 + hash(idx * 9.1) * 4.5);
          items.push({ x: xR, z: zDepth, w: 1.9 + hash(idx * 4.3) * 1.1, d: 1.8, h: hR, fog });
        }
        items.sort((a, b) => b.z - a.z);
        for (const b of items) {
          drawBuilding3D(b.x, b.z, b.w, b.d, b.h, camX, camY, b.fog);
        }
      }

      // 3D Radar Arcs in #FBBF24 expanding across the ground plane
      if (o.radarArcs) {
        const rz = o.beaconZ;
        const rWorld = travel + rz;
        const rx = routeCenterX(rWorld);
        const ry = 1.28 + terrainHeight(rx, rWorld) * 0.55;
        const rp = project(rx, ry, rz, camX, camY);
        if (rp) {
          for (let a = 0; a < 3; a++) {
            const phase = (t * 0.55 + a * 0.33) % 1;
            const rad = (55 + phase * 260) * (rp.s / 95);
            const fade = (1 - phase) * (o.lightMode ? 0.52 : 0.68);
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(
              rp.x,
              rp.y,
              rad * 1.55,
              rad * 0.48,
              0,
              Math.PI * 1.08,
              Math.PI * 1.92
            );
            ctx.strokeStyle = `rgba(251, 191, 36, ${fade.toFixed(3)})`;
            ctx.lineWidth = 3.5;
            ctx.stroke();

            // Complementary lower arc
            ctx.beginPath();
            ctx.ellipse(
              rp.x,
              rp.y,
              rad * 1.55,
              rad * 0.48,
              0,
              Math.PI * 0.12,
              Math.PI * 0.88
            );
            ctx.strokeStyle = `rgba(251, 191, 36, ${(fade * 0.65).toFixed(3)})`;
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 3D Route Curve (#E05A47)
      const routePts = [];
      for (let z = 34.0; z >= 1.6; z -= 0.75) {
        const zWorld = travel + z;
        const rx = routeCenterX(zWorld);
        const ry = 1.32 + terrainHeight(rx, zWorld) * 0.55;
        const p = project(rx, ry, z, camX, camY);
        if (p) routePts.push(p);
      }

      if (routePts.length > 2) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) ctx.lineTo(routePts[i].x, routePts[i].y);
        ctx.strokeStyle = "rgba(224, 90, 71, 0.30)";
        ctx.lineWidth = 20;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (let i = 1; i < routePts.length; i++) ctx.lineTo(routePts[i].x, routePts[i].y);
        ctx.strokeStyle = o.routeColor;
        ctx.lineWidth = 6.5;
        ctx.stroke();
        ctx.restore();
      }

      // 3D Pulsing Beacon Marker (#FBBF24)
      const bz = o.beaconZ;
      const bWorld = travel + bz;
      const bx = routeCenterX(bWorld);
      const by = 1.25 + terrainHeight(bx, bWorld) * 0.55;
      const bp = project(bx, by, bz, camX, camY);
      if (bp) {
        const pulse = (t * 1.4) % 1;
        for (let r = 0; r < 2; r++) {
          const rp = (pulse + r * 0.5) % 1;
          const rad = (20 + rp * 72) * (bp.s / 95);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(bp.x, bp.y, rad * 1.45, rad * 0.52, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 191, 36, ${(0.88 * (1 - rp)).toFixed(3)})`;
          ctx.lineWidth = 3.8;
          ctx.stroke();
          ctx.restore();
        }
        const stemTop = project(bx, by - 1.55, bz, camX, camY);
        if (stemTop) {
          ctx.beginPath();
          ctx.moveTo(bp.x, bp.y);
          ctx.lineTo(stemTop.x, stemTop.y);
          ctx.strokeStyle = "rgba(251, 191, 36, 0.78)";
          ctx.lineWidth = 3;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(stemTop.x, stemTop.y, Math.max(8, 12 * (bp.s / 95)), 0, Math.PI * 2);
          ctx.fillStyle = o.beaconColor;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#08171D";
          ctx.stroke();
        }
      }

      // Subtle 3D parallax UI cards drifting near edges (away from center & captions)
      if (o.parallaxCards) {
        const shiftX = -camX * 22;
        const p1x = 46 + shiftX * 0.7 + Math.sin(t * 1.1) * 10;
        const p1y = hY + 340 + Math.cos(t * 0.9) * 12;
        drawParallaxCard(p1x, p1y, 215, 48, "MOTO · VENEZUELA", "#FBBF24", o.lightMode ? 0.85 : 0.72);

        const p2x = W - 266 + shiftX * 0.9 + Math.cos(t * 1.0) * 10;
        const p2y = hY + 425 + Math.sin(t * 0.85) * 12;
        drawParallaxCard(p2x, p2y, 220, 48, "COBRO DIRECTO", "#E05A47", o.lightMode ? 0.85 : 0.72);
      }

      // Distance horizon fog band
      const fogBand = ctx.createLinearGradient(0, hY - 60, 0, hY + 250);
      if (o.lightMode) {
        fogBand.addColorStop(0, "rgba(244, 246, 245, 0.92)");
        fogBand.addColorStop(0.30, "rgba(244, 246, 245, 0.65)");
        fogBand.addColorStop(1, "rgba(244, 246, 245, 0)");
      } else {
        fogBand.addColorStop(0, "rgba(15, 45, 55, 0.92)");
        fogBand.addColorStop(0.28, "rgba(15, 45, 55, 0.70)");
        fogBand.addColorStop(1, "rgba(15, 45, 55, 0)");
      }
      ctx.fillStyle = fogBand;
      ctx.fillRect(0, hY - 60, W, 310);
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
