// Deterministic 3D urban fly-through engine for ENRUTA (HyperFrames hf-seek compatible)
// Periodic world math over LOOP_PERIOD = 45.0 units so total loopDuration (e.g. 26.40s)
// at camSpeed = 225.0 / loopDuration wraps seamlessly back to 00:00.
(function () {
  var LOOP_PERIOD = 45.0;
  var CELL_STEP = 4.5;
  var CELLS_PER_PERIOD = 10;

  function hash(n) {
    var idx = ((n % CELLS_PER_PERIOD) + CELLS_PER_PERIOD) % CELLS_PER_PERIOD;
    var s = Math.sin(idx * 127.1 + 311.7) * 43758.5453123;
    return s - Math.floor(s);
  }

  function lerp(a, b, u) {
    return a + (b - a) * Math.max(0, Math.min(1, u));
  }

  function easeInOut(u) {
    var c = Math.max(0, Math.min(1, u));
    return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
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
        gridColor: "42, 118, 140",
        routeColor: "#E05A47",
        beaconColor: "#FBBF24",
        horizonY: 0.56,
        horizonYEnd: null,
        horizonTransitionStart: 0.0,
        horizonTransitionEnd: 1.0,
        camSpeed: 225.0 / 26.4,
        startOffset: 0.0,
        loopDuration: 26.4,
        beaconZ: 14.0,
        routeMaxZ: 22.0,
        pulseCount: 4,
        buildings: true,
        radarArcs: true,
        motes: true,
        dofFog: true,
        camZoom: 0.96,
      },
      opts || {}
    );

    var lastT = 0;
    var kPeriod = (Math.PI * 2) / LOOP_PERIOD;

    function effectiveHorizonY(t) {
      if (o.horizonYEnd === null || o.horizonYEnd === undefined) return o.horizonY;
      if (t <= o.horizonTransitionStart) return o.horizonY;
      if (t >= o.horizonTransitionEnd) return o.horizonYEnd;
      var span = Math.max(0.001, o.horizonTransitionEnd - o.horizonTransitionStart);
      return lerp(o.horizonY, o.horizonYEnd, easeInOut((t - o.horizonTransitionStart) / span));
    }

    function terrainHeight(x, zWorld) {
      return (
        Math.sin(x * 0.22) * 0.42 +
        Math.cos(zWorld * kPeriod) * 0.32 +
        Math.sin(x * 0.14 + zWorld * kPeriod * 2) * 0.20
      );
    }

    function routeCenterX(zWorld) {
      return Math.sin(zWorld * kPeriod) * 2.35 + Math.cos(zWorld * kPeriod * 2) * 0.85;
    }

    function project(x, y, z, camX, camY, hFrac) {
      if (z <= 0.45) return null;
      var fov = W * o.camZoom;
      return {
        x: W * 0.5 + ((x - camX) * fov) / z,
        y: H * hFrac + ((y - camY) * fov) / z,
        s: fov / z,
        z: z,
      };
    }

    function drawBuilding3D(bx, bzDepth, bw, bd, bh, camX, camY, hFrac, fog, hasAccent) {
      var zWorld = (o.startOffset + lastT) * o.camSpeed + bzDepth;
      var yBase = 1.45 + terrainHeight(bx, zWorld) * 0.42;
      var yTop = yBase - bh;
      var hx = bw * 0.5;
      var hz = bd * 0.5;
      var zNear = bzDepth - hz;
      var zFar = bzDepth + hz;
      if (zNear <= 0.7) return;

      var fbl = project(bx - hx, yBase, zNear, camX, camY, hFrac);
      var fbr = project(bx + hx, yBase, zNear, camX, camY, hFrac);
      var ftl = project(bx - hx, yTop, zNear, camX, camY, hFrac);
      var ftr = project(bx + hx, yTop, zNear, camX, camY, hFrac);

      var bbl = project(bx - hx, yBase, zFar, camX, camY, hFrac);
      var bbr = project(bx + hx, yBase, zFar, camX, camY, hFrac);
      var btl = project(bx - hx, yTop, zFar, camX, camY, hFrac);
      var btr = project(bx + hx, yTop, zFar, camX, camY, hFrac);

      if (!fbl || !fbr || !ftl || !ftr || !btl || !btr) return;

      var f = Math.pow(Math.max(0.0, fog), 1.25);
      if (f <= 0.04) return;
      ctx.save();

      // Side face facing avenue
      if (bx > camX && bbl) {
        ctx.beginPath();
        ctx.moveTo(fbl.x, fbl.y);
        ctx.lineTo(ftl.x, ftl.y);
        ctx.lineTo(btl.x, btl.y);
        ctx.lineTo(bbl.x, bbl.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(8, 24, 30, " + (0.94 * f).toFixed(3) + ")";
        ctx.fill();
      } else if (bx < camX && bbr) {
        ctx.beginPath();
        ctx.moveTo(fbr.x, fbr.y);
        ctx.lineTo(ftr.x, ftr.y);
        ctx.lineTo(btr.x, btr.y);
        ctx.lineTo(bbr.x, bbr.y);
        ctx.closePath();
        ctx.fillStyle = "rgba(8, 24, 30, " + (0.94 * f).toFixed(3) + ")";
        ctx.fill();
      }

      // Roof face
      ctx.beginPath();
      ctx.moveTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(btr.x, btr.y);
      ctx.lineTo(btl.x, btl.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(26, 76, 92, " + (0.88 * f).toFixed(3) + ")";
      ctx.fill();

      // Front face
      ctx.beginPath();
      ctx.moveTo(fbl.x, fbl.y);
      ctx.lineTo(ftl.x, ftl.y);
      ctx.lineTo(ftr.x, ftr.y);
      ctx.lineTo(fbr.x, fbr.y);
      ctx.closePath();
      ctx.fillStyle = "rgba(15, 45, 55, " + (0.95 * f).toFixed(3) + ")";
      ctx.fill();

      // Crisp architectural rim
      ctx.strokeStyle = "rgba(82, 162, 184, " + (0.42 * f).toFixed(3) + ")";
      ctx.lineWidth = Math.max(1.0, 1.6 * f);
      ctx.stroke();

      // Subtle facade floor bands
      for (var row = 1; row <= 2; row++) {
        var frac = row * 0.30;
        var yBand = yTop + bh * frac;
        var bl = project(bx - hx * 0.72, yBand, zNear, camX, camY, hFrac);
        var br = project(bx + hx * 0.72, yBand, zNear, camX, camY, hFrac);
        if (bl && br) {
          ctx.beginPath();
          ctx.moveTo(bl.x, bl.y);
          ctx.lineTo(br.x, br.y);
          ctx.strokeStyle = "rgba(244, 246, 245, " + (0.14 * f).toFixed(3) + ")";
          ctx.lineWidth = Math.max(1.0, 1.5 * f);
          ctx.stroke();
        }
      }

      if (hasAccent) {
        ctx.beginPath();
        ctx.moveTo(ftl.x, ftl.y);
        ctx.lineTo(ftr.x, ftr.y);
        ctx.strokeStyle = "rgba(251, 191, 36, " + (0.72 * f).toFixed(3) + ")";
        ctx.lineWidth = Math.max(1.5, 2.4 * f);
        ctx.stroke();
      }

      ctx.restore();
    }

    function render(tSec) {
      var t = typeof tSec === "number" && isFinite(tSec) ? tSec : 0;
      lastT = t;
      var globalT = o.startOffset + t;
      var travel = globalT * o.camSpeed;
      var hFrac = effectiveHorizonY(t);
      var hY = H * hFrac;
      var camX = routeCenterX(travel + 4.5) * 0.48;
      var camY = -2.85 + Math.sin((globalT / o.loopDuration) * Math.PI * 6) * 0.16;

      ctx.clearRect(0, 0, W, H);

      var skyGrad = ctx.createLinearGradient(0, 0, 0, H);
      skyGrad.addColorStop(0, "#0A1E26");
      skyGrad.addColorStop(Math.max(0.12, hFrac - 0.06), "#0F2D37");
      skyGrad.addColorStop(Math.min(0.95, hFrac + 0.18), "#0B222A");
      skyGrad.addColorStop(1, "#08171D");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, W, H);

      // Urban grid lines
      var zMin = 2.0;
      var zMax = 35.0;
      var zStep = 1.5;
      var xCols = 14;
      var xSpan = 1.75;
      var zMod = ((travel % zStep) + zStep) % zStep;

      for (var z = zMax; z >= zMin; z -= zStep) {
        var zDepth = z - zMod;
        if (zDepth <= 0.65) continue;
        var zWorld = travel + zDepth;
        var fog = Math.max(0, Math.min(1, 1 - (zDepth - 2) / 31));
        if (fog <= 0.03) continue;

        ctx.beginPath();
        var started = false;
        for (var xi = -xCols; xi <= xCols; xi++) {
          var x = xi * xSpan;
          var y = 1.42 + terrainHeight(x, zWorld) * 0.48;
          var p = project(x, y, zDepth, camX, camY, hFrac);
          if (!p) continue;
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.strokeStyle = "rgba(" + o.gridColor + ", " + (0.38 * fog).toFixed(3) + ")";
        ctx.lineWidth = Math.max(1.0, 2.0 * fog);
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
          var gy = 1.42 + terrainHeight(gx, gzWorld) * 0.48;
          var gp = project(gx, gy, gzDepth, camX, camY, hFrac);
          if (!gp) continue;
          if (!gStarted) {
            ctx.moveTo(gp.x, gp.y);
            gStarted = true;
          } else {
            ctx.lineTo(gp.x, gp.y);
          }
        }
        ctx.strokeStyle = "rgba(" + o.gridColor + ", 0.22)";
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      // Minimalist 3D city silhouettes
      if (o.buildings) {
        var baseIdx = Math.floor(travel / CELL_STEP);
        var items = [];
        for (var idx = baseIdx + 8; idx >= baseIdx + 1; idx--) {
          var bDepth = idx * CELL_STEP - travel;
          if (bDepth < 2.2 || bDepth > 35) continue;
          var bFog = Math.max(0, Math.min(1, 1 - (bDepth - 2.2) / 32));
          var rc = routeCenterX(idx * CELL_STEP);

          var hL = 2.1 + hash(idx * 3 + 1) * 3.8;
          var xL = rc - (4.6 + hash(idx * 7 + 2) * 3.5);
          items.push({
            x: xL,
            z: bDepth,
            w: 1.9 + hash(idx * 2 + 1) * 1.1,
            d: 1.85,
            h: hL,
            fog: bFog,
            strip: idx % 3 === 0,
          });

          var hR = 2.1 + hash(idx * 5 + 3) * 3.8;
          var xR = rc + (4.6 + hash(idx * 9 + 4) * 3.5);
          items.push({
            x: xR,
            z: bDepth,
            w: 1.9 + hash(idx * 4 + 3) * 1.1,
            d: 1.85,
            h: hR,
            fog: bFog,
            strip: idx % 3 === 1,
          });
        }
        items.sort(function (a, b) { return b.z - a.z; });
        for (var bi = 0; bi < items.length; bi++) {
          var b = items[bi];
          drawBuilding3D(b.x, b.z, b.w, b.d, b.h, camX, camY, hFrac, b.fog, b.strip);
        }
      }

      // Radar pulse rings (#FBBF24) around destination beacon
      if (o.radarArcs) {
        var rz = o.beaconZ;
        var rWorld = travel + rz;
        var rx = routeCenterX(rWorld);
        var ry = 1.24 + terrainHeight(rx, rWorld) * 0.44;
        var rp = project(rx, ry, rz, camX, camY, hFrac);
        if (rp) {
          for (var a = 0; a < 3; a++) {
            var phase = (globalT * 0.65 + a * 0.33) % 1;
            var rad = (52 + phase * 240) * (rp.s / 95);
            var fade = (1 - phase) * 0.72;
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rad * 1.55, rad * 0.48, 0, Math.PI * 1.06, Math.PI * 1.94);
            ctx.strokeStyle = "rgba(251, 191, 36, " + fade.toFixed(3) + ")";
            ctx.lineWidth = 3.2;
            ctx.stroke();

            ctx.beginPath();
            ctx.ellipse(rp.x, rp.y, rad * 1.55, rad * 0.48, 0, Math.PI * 0.10, Math.PI * 0.90);
            ctx.strokeStyle = "rgba(251, 191, 36, " + (fade * 0.6).toFixed(3) + ")";
            ctx.lineWidth = 2.2;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // Terracotta route ribbon (#E05A47) capped at routeMaxZ
      var routePts = [];
      for (var rStep = o.routeMaxZ; rStep >= 1.6; rStep -= 0.65) {
        var zW = travel + rStep;
        var rcx = routeCenterX(zW);
        var rcy = 1.22 + terrainHeight(rcx, zW) * 0.44;
        var pt = project(rcx, rcy, rStep, camX, camY, hFrac);
        if (pt) {
          pt.fade = Math.max(0, Math.min(1, (o.routeMaxZ - rStep) / 6.0));
          pt.depth = rStep;
          routePts.push(pt);
        }
      }

      if (routePts.length > 2) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (var seg = 0; seg < routePts.length - 1; seg++) {
          var p0 = routePts[seg];
          var p1 = routePts[seg + 1];
          var al = Math.min(p0.fade, p1.fade);
          if (al <= 0.02) continue;

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = "rgba(224, 90, 71, " + (0.34 * al).toFixed(3) + ")";
          ctx.lineWidth = 22;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = "rgba(224, 90, 71, " + (0.98 * al).toFixed(3) + ")";
          ctx.lineWidth = 8.5;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = "rgba(244, 246, 245, " + (0.60 * al).toFixed(3) + ")";
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Traveling amber energy pulses (#FBBF24) racing forward along the route toward beaconZ
      if (o.pulseCount > 0) {
        for (var pi = 0; pi < o.pulseCount; pi++) {
          var pPhase = (globalT * 0.95 + pi / o.pulseCount) % 1;
          var pz = 2.0 + pPhase * (o.beaconZ - 2.0);
          var pWorld = travel + pz;
          var px = routeCenterX(pWorld);
          var py = 1.18 + terrainHeight(px, pWorld) * 0.44;
          var pp = project(px, py, pz, camX, camY, hFrac);
          if (pp) {
            var pRadius = Math.max(5, 11 * (pp.s / 95));
            var pAlpha = Math.sin(pPhase * Math.PI);
            ctx.save();
            ctx.beginPath();
            ctx.arc(pp.x, pp.y, pRadius * 1.9, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(251, 191, 36, " + (0.28 * pAlpha).toFixed(3) + ")";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(pp.x, pp.y, pRadius, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(251, 191, 36, " + (0.95 * pAlpha).toFixed(3) + ")";
            ctx.fill();
            ctx.beginPath();
            ctx.arc(pp.x, pp.y, pRadius * 0.45, 0, Math.PI * 2);
            ctx.fillStyle = "rgba(244, 246, 245, " + (0.95 * pAlpha).toFixed(3) + ")";
            ctx.fill();
            ctx.restore();
          }
        }
      }

      // 3D Destination Beacon (#FBBF24)
      var bz = o.beaconZ;
      var bWorld = travel + bz;
      var bpx = routeCenterX(bWorld);
      var bpy = 1.20 + terrainHeight(bpx, bWorld) * 0.44;
      var bp = project(bpx, bpy, bz, camX, camY, hFrac);
      if (bp) {
        var pulse = (globalT * 1.45) % 1;
        for (var r = 0; r < 2; r++) {
          var rPhase = (pulse + r * 0.5) % 1;
          var rad2 = (22 + rPhase * 74) * (bp.s / 95);
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(bp.x, bp.y, rad2 * 1.45, rad2 * 0.52, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(251, 191, 36, " + (0.90 * (1 - rPhase)).toFixed(3) + ")";
          ctx.lineWidth = 3.4;
          ctx.stroke();
          ctx.restore();
        }
        var stemTop = project(bpx, bpy - 1.75, bz, camX, camY, hFrac);
        var beamTop = project(bpx, bpy - 5.2, bz, camX, camY, hFrac);
        if (stemTop) {
          if (beamTop) {
            var beamGrad = ctx.createLinearGradient(bp.x, bp.y, beamTop.x, beamTop.y);
            beamGrad.addColorStop(0, "rgba(251, 191, 36, 0.50)");
            beamGrad.addColorStop(1, "rgba(251, 191, 36, 0)");
            ctx.beginPath();
            ctx.moveTo(bp.x, bp.y);
            ctx.lineTo(beamTop.x, beamTop.y);
            ctx.strokeStyle = beamGrad;
            ctx.lineWidth = Math.max(4, 9 * (bp.s / 95));
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.moveTo(bp.x, bp.y);
          ctx.lineTo(stemTop.x, stemTop.y);
          ctx.strokeStyle = "rgba(251, 191, 36, 0.95)";
          ctx.lineWidth = 3.2;
          ctx.stroke();

          var pinR = Math.max(9, 14 * (bp.s / 95));
          ctx.beginPath();
          ctx.arc(stemTop.x, stemTop.y, pinR * 1.7, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
          ctx.fill();

          ctx.beginPath();
          ctx.arc(stemTop.x, stemTop.y, pinR, 0, Math.PI * 2);
          ctx.fillStyle = o.beaconColor;
          ctx.fill();
        }
      }

      // Subtle atmospheric motes
      if (o.motes) {
        for (var m = 0; m < 28; m++) {
          var mPeriodZ = ((m * 1.65 - (travel % LOOP_PERIOD) + LOOP_PERIOD) % LOOP_PERIOD);
          var mz = 3.5 + (mPeriodZ / LOOP_PERIOD) * 26.0;
          var mx = (hash(m + 2) - 0.5) * 16.0;
          var my = -4.2 + hash(m + 5) * 4.6 + Math.sin((globalT / o.loopDuration) * Math.PI * 4 + m) * 0.22;
          var mp = project(mx, my, mz, camX, camY, hFrac);
          if (!mp) continue;
          var mAlpha = Math.max(0, Math.min(0.70, (1 - mz / 30) * 0.70));
          ctx.fillStyle = m % 3 === 0
            ? "rgba(251, 191, 36, " + mAlpha.toFixed(3) + ")"
            : "rgba(244, 246, 245, " + (mAlpha * 0.58).toFixed(3) + ")";
          ctx.beginPath();
          ctx.arc(mp.x, mp.y, Math.max(1.5, 3.4 * (1 - mz / 32)), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Subtle DOF fog band around horizon
      if (o.dofFog) {
        var fogBand = ctx.createLinearGradient(0, hY - 95, 0, hY + 145);
        fogBand.addColorStop(0, "rgba(15, 45, 55, 0)");
        fogBand.addColorStop(0.45, "rgba(15, 45, 55, 0.74)");
        fogBand.addColorStop(1, "rgba(15, 45, 55, 0)");
        ctx.fillStyle = fogBand;
        ctx.fillRect(0, hY - 95, W, 240);
      }
    }

    render(0);

    window.addEventListener("hf-seek", function (ev) {
      if (ev && ev.detail && typeof ev.detail.time === "number") {
        render(ev.detail.time);
      }
    });
  };
})();
