(function () {
  "use strict";

  const DEFAULT_MARKERS = [
    { lat: 37.78, lng: -122.42, label: "San Francisco" },
    { lat: 51.51, lng: -0.13, label: "London" },
    { lat: 35.68, lng: 139.69, label: "Tokyo" },
    { lat: -33.87, lng: 151.21, label: "Sydney" },
    { lat: 1.35, lng: 103.82, label: "Singapore" },
    { lat: 55.76, lng: 37.62, label: "Moscow" },
    { lat: -23.55, lng: -46.63, label: "Sao Paulo" },
    { lat: 19.43, lng: -99.13, label: "Mexico City" },
    { lat: 28.61, lng: 77.21, label: "Delhi" },
    { lat: 36.19, lng: 44.01, label: "Erbil" },
  ];

  const DEFAULT_CONNECTIONS = [
    { from: [37.78, -122.42], to: [51.51, -0.13] },
    { from: [51.51, -0.13], to: [35.68, 139.69] },
    { from: [35.68, 139.69], to: [-33.87, 151.21] },
    { from: [37.78, -122.42], to: [1.35, 103.82] },
    { from: [51.51, -0.13], to: [28.61, 77.21] },
    { from: [37.78, -122.42], to: [-23.55, -46.63] },
    { from: [1.35, 103.82], to: [-33.87, 151.21] },
    { from: [28.61, 77.21], to: [36.19, 44.01] },
    { from: [51.51, -0.13], to: [36.19, 44.01] },
  ];

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function hexToRgb(hex) {
    const clean = (hex || "").trim();
    const match = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(clean);
    if (!match) return { r: 15, g: 168, b: 138 };
    return {
      r: parseInt(match[1], 16),
      g: parseInt(match[2], 16),
      b: parseInt(match[3], 16),
    };
  }

  function latLngToXYZ(lat, lng, radius) {
    const phi = ((90 - lat) * Math.PI) / 180;
    const theta = ((lng + 180) * Math.PI) / 180;
    return [
      -(radius * Math.sin(phi) * Math.cos(theta)),
      radius * Math.cos(phi),
      radius * Math.sin(phi) * Math.sin(theta),
    ];
  }

  function rotateY(x, y, z, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [x * cos + z * sin, y, -x * sin + z * cos];
  }

  function rotateX(x, y, z, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    return [x, y * cos - z * sin, y * sin + z * cos];
  }

  function project(x, y, z, cx, cy, fov) {
    const scale = fov / (fov + z);
    return [x * scale + cx, y * scale + cy, z];
  }

  function buildDots(numDots) {
    const dots = [];
    const goldenRatio = (1 + Math.sqrt(5)) / 2;
    for (let i = 0; i < numDots; i += 1) {
      const theta = (2 * Math.PI * i) / goldenRatio;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / numDots);
      const x = Math.cos(theta) * Math.sin(phi);
      const y = Math.cos(phi);
      const z = Math.sin(theta) * Math.sin(phi);
      dots.push([x, y, z]);
    }
    return dots;
  }

  function initHeroGlobe() {
    const canvas = document.getElementById("heroGlobeCanvas");
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const rootStyles = getComputedStyle(document.documentElement);
    const primary = rootStyles.getPropertyValue("--primary") || "#0fa88a";
    const primaryLight = rootStyles.getPropertyValue("--primary-light") || "#12c9a8";
    const rgb = hexToRgb(primary);
    const rgbLight = hexToRgb(primaryLight);

    const dotColor = (alpha) => `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${alpha})`;
    const arcColor = `rgba(${rgbLight.r}, ${rgbLight.g}, ${rgbLight.b}, 0.45)`;
    const markerColor = `rgba(${rgbLight.r}, ${rgbLight.g}, ${rgbLight.b}, 1)`;

    const dots = buildDots(1200);
    const connections = DEFAULT_CONNECTIONS;
    const markers = DEFAULT_MARKERS;

    let rotY = 0.4;
    let rotX = 0.3;
    let animationId = 0;
    let time = 0;
    const autoRotateSpeed = 0.002;

    const drag = {
      active: false,
      startX: 0,
      startY: 0,
      startRotY: 0,
      startRotX: 0,
    };

    function draw() {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);

      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.38;
      const fov = 600;

      if (!drag.active) rotY += autoRotateSpeed;

      time += 0.015;
      ctx.clearRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(cx, cy, radius * 0.8, cx, cy, radius * 1.5);
      glow.addColorStop(0, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.08)`);
      glow.addColorStop(1, `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0)`);
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`;
      ctx.lineWidth = 1;
      ctx.stroke();

      for (let i = 0; i < dots.length; i += 1) {
        let [x, y, z] = dots[i];
        x *= radius;
        y *= radius;
        z *= radius;
        [x, y, z] = rotateX(x, y, z, rotX);
        [x, y, z] = rotateY(x, y, z, rotY);
        if (z > 0) continue;

        const [sx, sy] = project(x, y, z, cx, cy, fov);
        const depthAlpha = Math.max(0.1, 1 - (z + radius) / (2 * radius));
        const dotSize = 1 + depthAlpha * 0.8;
        ctx.beginPath();
        ctx.arc(sx, sy, dotSize, 0, Math.PI * 2);
        ctx.fillStyle = dotColor(depthAlpha.toFixed(2));
        ctx.fill();
      }

      for (let i = 0; i < connections.length; i += 1) {
        const [lat1, lng1] = connections[i].from;
        const [lat2, lng2] = connections[i].to;
        let [x1, y1, z1] = latLngToXYZ(lat1, lng1, radius);
        let [x2, y2, z2] = latLngToXYZ(lat2, lng2, radius);

        [x1, y1, z1] = rotateX(x1, y1, z1, rotX);
        [x1, y1, z1] = rotateY(x1, y1, z1, rotY);
        [x2, y2, z2] = rotateX(x2, y2, z2, rotX);
        [x2, y2, z2] = rotateY(x2, y2, z2, rotY);

        if (z1 > radius * 0.3 && z2 > radius * 0.3) continue;

        const [sx1, sy1] = project(x1, y1, z1, cx, cy, fov);
        const [sx2, sy2] = project(x2, y2, z2, cx, cy, fov);

        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;
        const midZ = (z1 + z2) / 2;
        const midLen = Math.sqrt(midX * midX + midY * midY + midZ * midZ);
        const arcHeight = radius * 1.25;
        const elevX = (midX / midLen) * arcHeight;
        const elevY = (midY / midLen) * arcHeight;
        const elevZ = (midZ / midLen) * arcHeight;
        const [scx, scy] = project(elevX, elevY, elevZ, cx, cy, fov);

        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.quadraticCurveTo(scx, scy, sx2, sy2);
        ctx.strokeStyle = arcColor;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        const t = (Math.sin(time * 1.2 + lat1 * 0.1) + 1) / 2;
        const tx = (1 - t) * (1 - t) * sx1 + 2 * (1 - t) * t * scx + t * t * sx2;
        const ty = (1 - t) * (1 - t) * sy1 + 2 * (1 - t) * t * scy + t * t * sy2;

        ctx.beginPath();
        ctx.arc(tx, ty, 2, 0, Math.PI * 2);
        ctx.fillStyle = markerColor;
        ctx.fill();
      }

      for (let i = 0; i < markers.length; i += 1) {
        const marker = markers[i];
        let [x, y, z] = latLngToXYZ(marker.lat, marker.lng, radius);
        [x, y, z] = rotateX(x, y, z, rotX);
        [x, y, z] = rotateY(x, y, z, rotY);

        if (z > radius * 0.1) continue;

        const [sx, sy] = project(x, y, z, cx, cy, fov);
        const pulse = Math.sin(time * 2 + marker.lat) * 0.5 + 0.5;

        ctx.beginPath();
        ctx.arc(sx, sy, 4 + pulse * 4, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgbLight.r}, ${rgbLight.g}, ${rgbLight.b}, ${0.2 + pulse * 0.15})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = markerColor;
        ctx.fill();

        if (marker.label) {
          ctx.font = "10px 'DM Sans', system-ui, sans-serif";
          ctx.fillStyle = `rgba(${rgbLight.r}, ${rgbLight.g}, ${rgbLight.b}, 0.65)`;
          ctx.fillText(marker.label, sx + 8, sy + 3);
        }
      }

      animationId = requestAnimationFrame(draw);
    }

    function onPointerDown(e) {
      drag.active = true;
      drag.startX = e.clientX;
      drag.startY = e.clientY;
      drag.startRotY = rotY;
      drag.startRotX = rotX;
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    }

    function onPointerMove(e) {
      if (!drag.active) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      rotY = drag.startRotY + dx * 0.005;
      rotX = clamp(drag.startRotX + dy * 0.005, -1, 1);
    }

    function onPointerUp() {
      drag.active = false;
    }

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("pointerleave", onPointerUp);

    draw();

    window.addEventListener("beforeunload", function cleanup() {
      cancelAnimationFrame(animationId);
    });
  }

  document.addEventListener("DOMContentLoaded", initHeroGlobe);
})();
