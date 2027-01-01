import { useEffect, useRef } from "react";

const COLORS = ["#fff3c4", "#ffd76a", "#f5b82e", "#ff9d3c", "#ffffff"];
const GRAVITY = 95;
const random = (min, max) => min + Math.random() * (max - min);

/* Decorative sky. Runs only while visible; each new `salvo` value fires a volley. */
export default function Fireworks({ paused, salvo }) {
  const canvasRef = useRef(null);
  const volleyRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (paused || typeof IntersectionObserver !== "function" || !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches) return;
    const context = canvas.getContext("2d");
    let width = 0, height = 0, frame = 0, last = 0, nextLaunch = 0;
    let rockets = [], sparks = [], glows = [];

    const launch = (delay = 0) => rockets.push({
      x: random(.06, .94) * width, y: height + 10, target: random(.06, .34) * height, delay,
      speed: random(.8, 1.1) * height, color: COLORS[Math.floor(random(0, 4))],
    });
    const burst = ({ x, y, color }) => {
      const willow = Math.random() < .35;
      const reach = random(.75, 1.2) * Math.min(190, width * .3);
      glows.push({ x, y, radius: reach * .9, life: 1 });
      for (let i = 0; i < 120; i++) {
        const angle = random(0, Math.PI * 2);
        const speed = reach * (willow ? random(.2, 1) : random(.88, 1.06) * [1, 1, .66, .33][i % 4]) * 1.5;
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0,
          life: willow ? random(1.7, 2.5) : random(.9, 1.5), tail: willow ? .22 : .12,
          color: Math.random() < .75 ? color : COLORS[Math.floor(random(0, COLORS.length))] });
      }
    };
    const line = (x, y, toX, toY, color, alpha) => {
      context.globalAlpha = alpha;
      context.strokeStyle = color;
      context.beginPath(); context.moveTo(x, y); context.lineTo(toX, toY); context.stroke();
    };
    const draw = (time) => {
      const step = Math.min((time - last) / 1000, .05);
      last = time;
      if (time > nextLaunch) { launch(); nextLaunch = time + random(650, 1500); }
      context.clearRect(0, 0, width, height);
      rockets = rockets.filter((rocket) => {
        rocket.delay -= step;
        if (rocket.delay > 0) return true;
        rocket.y -= rocket.speed * step;
        line(rocket.x, rocket.y, rocket.x, rocket.y + 26, rocket.color, .8);
        if (rocket.y > rocket.target) return true;
        burst(rocket);
        return false;
      });
      glows = glows.filter((glow) => {
        glow.life -= step * 2.2;
        if (glow.life <= 0) return false;
        const light = context.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, glow.radius);
        light.addColorStop(0, "#ffe9a8"); light.addColorStop(.25, "#f2b23c88"); light.addColorStop(1, "#f2b23c00");
        context.globalAlpha = glow.life * .5;
        context.fillStyle = light;
        context.fillRect(glow.x - glow.radius, glow.y - glow.radius, glow.radius * 2, glow.radius * 2);
        return true;
      });
      const drag = Math.exp(-1.5 * step);
      sparks = sparks.filter((spark) => {
        spark.age += step;
        spark.vx *= drag;
        spark.vy = spark.vy * drag + GRAVITY * step;
        spark.x += spark.vx * step;
        spark.y += spark.vy * step;
        if (spark.age >= spark.life) return false;
        line(spark.x, spark.y, spark.x - spark.vx * spark.tail, spark.y - spark.vy * spark.tail, spark.color, 1 - spark.age / spark.life);
        return true;
      });
      frame = requestAnimationFrame(draw);
    };
    const resize = new ResizeObserver(() => {
      const density = Math.min(window.devicePixelRatio || 1, 1.5);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = width * density; canvas.height = height * density;
      context.scale(density, density);
      context.lineWidth = 2.4; context.lineCap = "round"; context.globalCompositeOperation = "lighter";
    });
    resize.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (!entry.isIntersecting) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    });
    visibility.observe(canvas);
    volleyRef.current = () => { for (let i = 0; i < 9; i++) launch(i * .13); };
    return () => {
      cancelAnimationFrame(frame); resize.disconnect(); visibility.disconnect();
      context.clearRect(0, 0, width, height);
      volleyRef.current = null;
    };
  }, [paused]);

  useEffect(() => { if (salvo) volleyRef.current?.(); }, [salvo]);

  return <canvas ref={canvasRef} className="ny-sky" aria-hidden="true" />;
}
