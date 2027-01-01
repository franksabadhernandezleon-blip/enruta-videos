// Deterministic 3D fly-through engine for ENRUTA (HyperFrames hf-seek compatible)
// Periodic world math over LOOP_PERIOD = 45.0 units (10 * cellStep = 30 * zStep)
// so a 26.40s reel at camSpeed = 225.0 / 26.40 loops frame-accurately back to 00:00.
(function () {
  var LOOP_PERIOD = 45.0;
  var CELL_STEP = 4.5;
  var CELLS_PER_PERIOD = 10;

  function hash(n) {
    var idx = ((n % CELLS_PER_PERIOD) + CELLS_PER_PERIOD) % CELLS_PER_PERIOD;
    var s = Math.sin(idx * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  window.ENRUTA_ROUTE3D = function initRoute3D(canvasId, opts) {
    var canvas = document.getElementById(canvasId);
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var W = canvas.width || 1080;
    var H = canvas.height || 1920;
    var o = Object.assign(
      {
        bg: "#0F2D37",
        gridColor: "42, 118, 138",
        routeColor: "#E05A47",
        beaconColor: "#FBBF24",
        horizonY: 0.48,
        camSpeed: 225.0 / 26.4,
        startOffset: 0.0,
        loopDuration: 26.4,
        beaconZ: 15.0,
        buildings: true,
        radarArcs: true,
        motes: true,
      },
      opts || {}
    );

    var lastT = 0;
    var kPeriod = (Math.PI * 2) / LOOP_PERIOD;

    function terrainHeight(x, zWorld) {
      return (
        Math.sin(x * 0.24) * 0.48 +
        Math.cos(zWorld * kPeriod) * 0.36 +
        Math.sin(x * 0.14 + zWorld * kPeriod * 2) * 0.24
      );
    }

    function routeCenterX(zWorld) {
      return Math.sin(zWorld * kPeriod) * 2.4 + Math.cos(zWorld * kPeriod * 2) * 0.9;
    }

    function project(x, y, z, camX, camY) {
      if (z <= 0.45) return null;
      var fov = W * 0.94;
      return {
        x: W * 0.5 + ((x - camX) * fov) / z,
        y: H * o.horizonY + ((y - camY) * fov) / z,
        s: fov / z,
        z: z,
      };
    }

    function drawBuilding3D(bx, bzDepth, bw, bd, bh, camX, camY, fog, hasBeaconStrip) {
      var zWorld = (o.startOffset + lastT) * o.camSpeed + bzDepth;
      var yBase = 1.45 + terrainHeight(bx, zWorld) * 0.46;
      var yTop = yBase - bh;
      var hx = bw * 0.5;
      var hz = bd * 0.5;
      var zNear = bzDepth - hz;
      var zFar = bzDepth + hz;
      if (zNear <= 0.7) return;

      var fbl = project(bx - hx, yBase, zNear, camX, camY);
      var fbr = project(bx + hx, yBase, zNear, camX, camY);
      var ftl = project(bx - hx, yTop, zNear, camX, camY);
      var ftr = project(bx + hx, yTop, zNear, camX, camY);

      var bbl = project(bx - hx, yBase, zFar, camX, camY);
      var bbr = project(bx + hx, yBase, zFar, camX, camY);
      var btl = project(bx - hx, yTop, zFar, camX, camY);
      var btr = project(bx + hx, yTop, zFar, camX, camY);

      if (!fbl || !fbr || !ftl || !ftr || !btl || !btr) return;

      var f = Math.max(0.08, fog);
      ctx.save();

      // Shadowed inner side face (#07161C) for crisp 3D depth
      if (bx > camX && bbl) {
        ctx.beginPath();
        ctx.moveTo(fbl.x, fbl.y);
        ctx.lineTo(ftl.x, ftl.y);
        ctx.lineTo(btl.x, btl.y);
        ctx.lineTo(bbl.x, bbl.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(7, 22, 28, " + (0.96 * f).toFixed(3) + ")";
        ctx.fill();
      } else if (bx < camX && bbr) {
        ctx.beginPath();
        ctx.moveTo(fbr.x, fbr.y);
        ctx.lineTo(ftr.x, ftr.y);
        ctx.lineTo(btr.x, btr.y);
        ctx.lineTo(bbr.x, bbr.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(7, 22, 28, " + (0.96 * f).toFixed(3) + ")";
        ctx.fill();
      }

      // Lit top roof plane (#1C5263) with crisp rim light
      ctx.beginPath();
      ctx.moveTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(btr.x, btr.y);
      ctx.lineTo(btl.x, btl.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(28, 82, 99, " + (0.92 * f).toFixed(3) + ")";
      ctx.fill();

      // Crisp front face (#113542 -> #0F2D37 gradient)
      ctx.beginPath();
      ctx.moveTo(fbl.x, fbl.y);
      ctx.lineTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(fbr.x, fbr.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(17, 53, 66, " + (0.94 * f).toFixed(3) + ")";
      ctx.fill();

      // Specular top-edge & silhouette wireframe (#3A8FA6)
      ctx.strokeStyle = "rgba(58, 143, 166, " + (0.68 * f).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.2, 2.1 * f);
      ctx.stroke();

      // Crisp top lip highlight
      ctx.beginPath();
      ctx.moveTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.strokeStyle = hasBeaconStrip
        ? "rgba(251, 191, 36, " + (0.85 * f).toFixed(3) + ")"
        : "rgba(148, 212, 228, " + (0.50 * f).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.4, 2.6 * f);
      ctx.stroke();

      ctx.restore();
    }

    function render(tSec) {
      var t = typeof tSec === "number" && isFinite(tSec) ? tSec : 0;
      lastT = t;
      var globalT = o.startOffset + t;
      var travel = globalT * o.camSpeed;
      var camX = routeCenterX(travel + 4.5) * 0.48;
      var camY = -2.85 + Math.sin((globalT / o.loopDuration) * Math.PI * 6) * 0.14;
      var hY = H * o.horizonY;

      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = o.bg;
      ctx.fillRect(0, 0, W, H);

      // Clean Petroleo horizon depth band (zero yellow wash)
      var skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, "#0B222A");
      skyGrad.addColorStop(Math.max(0.1, o.horizonY - 0.04), "#0F2D37");
      skyGrad.addColorStop(Math.min(0.95, o.horizonY + 0.18), "#091B22");
      skyGrad.addColorStop(1, "#071419");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // 3D Terrain Grid
      var zMin = 2.0;
      var zMax = 38.0;
      var zStep = 1.5;
      var xCols = 14;
      var xSpan = 1.75;
      var zMod = ((travel % zStep) + zStep) % zStep;

      for (var z = zMax; z >= zMin; z -= zStep) {
        var zDepth = z - zMod;
        if (zDepth <= 0.65) continue;
        var zWorld = travel + zDepth;
        var fog = Math.max(0, Math.min(1, 1 - (zDepth - 2) / 34));
        if (fog <= 0.02) continue;

        ctx.beginPath();
        var started = false;
        for (var xi = -xCols; xi <= xCols; xi++) {
          var x = xi * xSpan;
          var y = 1.42 + terrainHeight(x, zWorld) * 0.56;
          var p = project(x, y, zDepth, camX, camY);
          if (!p) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.strokeStyle = "rgba(" + o.gridColor + ", " + (0.48 * fog).toFixed(3) + ")";
        ctx.lineWidth = Math.max(1.0, 2.2 * fog);
        ctx.stroke();
      }

      for (var xj = -xCols; xj <= xCols; xj += 2) {
        var gx = xj * xSpan;
        ctx.beginPath();
        var gStarted = false;
        for (var gz = zMax; gz >= zMin; gz -= zStep) {
          var gzDepth = gz - zMod;
          if (gzDepth <= 0.65) continue;
          var gzWorld = travel + gzDepth;
          var gy = 1.42 + terrainHeight(gx, gzWorld) * 0.56;
          var gp = project(gx, gy, gzDepth, camX, camY);
          if (!gp) continue;
          if (!gStarted) {
            ctx.moveTo(gp.x, gp.y);
            gStarted = true;
          } else {
            ctx.lineTo(gp.x, gp.y);
          }
        }
        ctx.strokeStyle = "rgba(" + o.gridColor + ", 0.24)";
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // Crisp 3D #0F2D37 city buildings flanking the route (back-to-front)
      if (o.buildings) {
        var baseIdx = Math.floor(travel / CELL_STEP);
        var items = [];
        for (var idx = baseIdx + 8; idx >= baseIdx + 1; idx--) {
          var bDepth = idx * CELL_STEP - travel;
          if (bDepth < 2.2 || bDepth > 36) continue;
          var bFog = Math.max(0, Math.min(1, 1 - (bDepth - 2.2) / 33));
          var rc = routeCenterX(idx * CELL_STEP);

          var hL = 1.9 + hash(idx * 3 + 1) * 3.8;
          var xL = rc - (4.6 + hash(idx * 7 + 2) * 3.8);
          items.push({
            x: xL,
            z: bDepth,
            w: 2.0 + hash(idx * 2 + 1) * 1.1,
            d: 1.9,
            h: hL,
            fog: bFog,
            strip: idx % 3 === 0,
          });

          var hR = 1.9 + hash(idx * 5 + 3) * 3.8;
          var xR = rc + (4.6 + hash(idx * 9 + 4) * 3.8);
          items.push({
            x: xR,
            z: bDepth,
            w: 2.0 + hash(idx * 4 + 3) * 1.1,
            d: 1.9,
            h: hR,
            fog: bFog,
            strip: idx % 3 === 1,
          });
        }
        items.sort(function (a, b) { return b.z - a.z; });
        for (var bi = 0; bi < items.length; bi++) {
          var b = items[bi];
          drawBuilding3D(b.x, b.z, b.w, b.d, b.h, camX, camY, b.fog, b.strip);
        }
      }

      // 3D Radar Arcs (#FBBF24)
      if (o.radarArcs) {
        var rz = o.beaconZ;
        var rWorld = travel + rz;
        var rx = routeCenterX(rWorld);
        var ry = 1.24 + terrainHeight(rx, rWorld) * 0.48;
        var rp = project(rx, ry, rz, camX, camY);
        if (rp) {
          for (var a = 0; a < 3; a++) {
            var phase = (globalT * 0.55 + a * 0.33) % 1;
            var rad = (52 + phase * 240) * (rp.s / 95);
            var fade = (1 - phase) * 0.72;
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rad * 1.55, rad * 0.48, 0, Math.PI * 1.08, Math.PI * 1.92);
            ctx.strokeStyle = "rgba(251, 191, 36, " + fade.toFixed(3) + ")";
            ctx.lineWidth = 3.5;
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rad * 1.55, rad * 0.48, 0, Math.PI * 0.12, Math.PI * 0.88);
            ctx.strokeStyle = "rgba(251, 191, 36, " + (fade * 0.65).toFixed(3) + ")";
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 3D Elevated Route Ribbon (#E05A47 + crisp #F4F6F5 core thread)
      var routePts = [];
      for (var rStep = 34.0; rStep >= 1.8; rStep -= 0.75) {
        var zW = travel + rStep;
        var rcx = routeCenterX(zW);
        var rcy = 1.22 + terrainHeight(rcx, zW) * 0.48;
        var pt = project(rcx, rcy, rStep, camX, camY);
        if (pt) routePts.push(pt);
      }

      if (routePts.length > 2) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (var i = 1; i < routePts.length; i++) ctx.lineTo(routePts[i].x, routePts[i].y);
        ctx.strokeStyle = "rgba(224, 90, 71, 0.34)";
        ctx.lineWidth = 22;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (var j = 1; j < routePts.length; j++) ctx.lineTo(routePts[j].x, routePts[j].y);
        ctx.strokeStyle = o.routeColor;
        ctx.lineWidth = 9;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(routePts[0].x, routePts[0].y);
        for (var k = 1; k < routePts.length; k++) ctx.lineTo(routePts[k].x, routePts[k].y);
        ctx.strokeStyle = "rgba(244, 246, 245, 0.58)";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.restore();
      }

      // 3D Pulsing Beacon Marker (#FBBF24)
      var bz = o.beaconZ;
      var bWorld = travel + bz;
      var bpx = routeCenterX(bWorld);
      var bpy = 1.20 + terrainHeight(bpx, bWorld) * 0.48;
      var bp = project(bpx, bpy, bz, camX, camY);
      if (bp) {
        var pulse = (globalT * 1.4) % 1;
        for (var r = 0; r < 2; r++) {
          var rPhase = (pulse + r * 0.5) % 1;
          var rad2 = (22 + rPhase * 74) * (bp.s / 95);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(bp.x, bp.y, rad2 * 1.45, rad2 * 0.52, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(251, 191, 36, " + (0.9 * (1 - rPhase)).toFixed(3) + ")";
          ctx.lineWidth = 3.8;
          ctx.stroke();
          ctx.restore();
        }
        var stemTop = project(bpx, bpy - 1.6, bz, camX, camY);
        if (stemTop) {
          ctx.beginPath();
          ctx.moveTo(bp.x, bp.y);
          ctx.lineTo(stemTop.x, stemTop.y);
          ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
          ctx.lineWidth = 3.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(stemTop.x, stemTop.y, Math.max(9, 13 * (bp.s / 95)), 0, Math.PI * 2);
          ctx.fillStyle = o.beaconColor;
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = "#08171D";
          ctx.stroke();
        }
      }

      // Deterministic 3D depth motes (#FBBF24 / #F4F6F5) synced cleanly across loop
      if (o.motes) {
        for (var m = 0; m < 28; m++) {
          var mPeriodZ = ((m * 1.65 - (travel % LOOP_PERIOD) + LOOP_PERIOD) % LOOP_PERIOD);
          var mz = 3.5 + (mPeriodZ / LOOP_PERIOD) * 30.0;
          var mx = (hash(m + 2) - 0.5) * 18.0;
          var my = -4.2 + hash(m + 5) * 4.6 + Math.sin((globalT / o.loopDuration) * Math.PI * 4 + m) * 0.25;
          var mp = project(mx, my, mz, camX, camY);
          if (!mp) continue;
          var mAlpha = Math.max(0, Math.min(0.85, (1 - mz / 34) * 0.85));
          ctx.fillStyle = m % 3 === 0
            ? "rgba(251, 191, 36, " + mAlpha.toFixed(3) + ")"
            : "rgba(244, 246, 245, " + (mAlpha * 0.65).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, Math.max(1.8, 3.8 * (1 - mz / 35)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft top/bottom vignette keeping horizon crisp
      var fogBand = ctx.createLinearGradient(0, hY - 50, 0, hY + 120);
      fogBand.addColorStop(0, "rgba(15, 45, 55, 0.45)");
      fogBand.addColorStop(1, "rgba(15, 45, 55, 0)");
      ctx.fillStyle = fogBand;
      ctx.fillRect(0, hY - 50, W, 170);
    }

    render(0);

    window.addEventListener("hf-seek", function (ev) {
      if (ev && ev.detail && typeof ev.detail.time === "number") {
        render(ev.detail.time);
      }
    });
  };
})();
