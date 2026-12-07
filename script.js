
"use strict";

// =============================================
// VERSION 7 - CINEMATIC SILK LILY GARDEN
// =============================================

const canvas =
    document.getElementById("flowerCanvas") ||
    document.querySelector("canvas");

const ctx = canvas.getContext("2d");

const PI = Math.PI;
const TAU = PI * 2;

let W = 0;
let H = 0;
let DPR = 1;

let time = 0;
let bloomStart = 0;
let paused = false;
let seed = 17321;

const flowerCache = new Map();
const particles = [];

// =============================================
// CUSTOMIZABLE SETTINGS
// =============================================

const CONFIG = {
    bloomDuration: 3.8,
    bloomFrames: 24,

    petalLength: 175,
    petalWidth: 53,
    petalCurl: 43,

    petalOpacity: 1,
    filamentCount: 155,
    filamentBrightness: 0.38,

    edgeHairCount: 90,
    spotCount: 48,

    glow: 17,
    particleCount: 110,

    bouquetScale: 1.05,
    swayAmount: 0.025
};

// =============================================
// MATHEMATICAL UTILITIES
// =============================================

function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
}

function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
}

function rng(s) {
    return function () {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
    };
}

function rotateX(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);

    return {
        x: p.x,
        y: p.y * c - p.z * s,
        z: p.y * s + p.z * c
    };
}

function rotateY(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);

    return {
        x: p.x * c + p.z * s,
        y: p.y,
        z: -p.x * s + p.z * c
    };
}

function rotateZ(p, a) {
    const c = Math.cos(a);
    const s = Math.sin(a);

    return {
        x: p.x * c - p.y * s,
        y: p.x * s + p.y * c,
        z: p.z
    };
}

function orient(p, flower) {
    p = rotateX(p, flower.rx);
    p = rotateY(p, flower.ry);
    p = rotateZ(p, flower.rz);

    return p;
}

function project(p) {
    const camera = 750;

    const perspective =
        camera / Math.max(180, camera - p.z);

    return {
        x: p.x * perspective,
        y: p.y * perspective,
        z: p.z
    };
}

// =============================================
// NATURAL THREE-DIMENSIONAL PETALS
// =============================================

function petalSurface(u, v, index, bloom) {

    const length =
        CONFIG.petalLength +
        Math.sin(index * 2.4) * 10;

    const width =
        CONFIG.petalWidth +
        Math.cos(index * 1.9) * 5;

    const shape = Math.pow(
        Math.max(0, Math.sin(PI * u)),
        0.78
    );

    const asymmetry =
        Math.sin(index * 2.1) *
        12 * u * u;

    const ripple =
        Math.sin(u * 15 + index) *
        2.2 *
        shape *
        Math.pow(Math.abs(v), 4);

    const x =
        v * width * shape +
        asymmetry +
        ripple;

    const y =
        -length * u +
        9 * Math.pow(u, 4);

    const z =
        34 * Math.sin(PI * u) *
        (1 - v * v) -

        CONFIG.petalCurl *
        Math.pow(u, 4) +

        12 * v * v *
        Math.sin(PI * u);

    let p = {
        x: x * (0.12 + 0.88 * bloom),
        y: y * (0.18 + 0.82 * bloom),
        z: z * bloom
    };

    p = rotateX(
        p,
        -1.15 * (1 - bloom)
    );

    const angle =
        index * TAU / 6 +
        Math.sin(index * 3.1) * 0.045;

    return rotateZ(p, angle);
}

function worldPoint(u, v, index, flower, bloom) {

    return orient(
        petalSurface(u, v, index, bloom),
        flower
    );
}

function petalPoint(u, v, index, flower, bloom) {

    return project(
        worldPoint(u, v, index, flower, bloom)
    );
}

// =============================================
// REALISTIC DIRECTIONAL LIGHTING
// =============================================

function getLight(u, v, index, flower, bloom) {

    const p1 = worldPoint(
        clamp(u - 0.005, 0, 1),
        v, index, flower, bloom
    );

    const p2 = worldPoint(
        clamp(u + 0.005, 0, 1),
        v, index, flower, bloom
    );

    const p3 = worldPoint(
        u,
        clamp(v - 0.01, -1, 1),
        index, flower, bloom
    );

    const p4 = worldPoint(
        u,
        clamp(v + 0.01, -1, 1),
        index, flower, bloom
    );

    const ax = p2.x - p1.x;
    const ay = p2.y - p1.y;
    const az = p2.z - p1.z;

    const bx = p4.x - p3.x;
    const by = p4.y - p3.y;
    const bz = p4.z - p3.z;

    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;

    const magnitude =
        Math.hypot(nx, ny, nz) || 1;

    nx /= magnitude;
    ny /= magnitude;
    nz /= magnitude;

    if (nz < 0) {
        nx *= -1;
        ny *= -1;
        nz *= -1;
    }

    const diffuse = Math.max(
        0,
        nx * -0.45 +
        ny * -0.55 +
        nz * 0.70
    );

    return 0.18 + diffuse * 0.82;
}

// =============================================
// CINEMATIC PETAL RENDERING
// =============================================

function drawPetal(g, index, flower, bloom) {

    g.save();

    const r = rng(
        seed + index * 971 +
        flower.id * 173 + 1
    );

    function point(u, v) {
        return petalPoint(
            u, v, index, flower, bloom
        );
    }

    function trace(v, steps = 48) {

        for (let j = 0; j <= steps; j++) {

            const p = point(j / steps, v);

            if (j === 0) {
                g.moveTo(p.x, p.y);
            } else {
                g.lineTo(p.x, p.y);
            }
        }
    }

    // Create the petal silhouette

    const outline = new Path2D();

    for (let j = 0; j <= 60; j++) {

        const p = point(j / 60, -1);

        if (j === 0) {
            outline.moveTo(p.x, p.y);
        } else {
            outline.lineTo(p.x, p.y);
        }
    }

    for (let j = 60; j >= 0; j--) {

        const p = point(j / 60, 1);

        outline.lineTo(p.x, p.y);
    }

    outline.closePath();

    const base = point(0, 0);
    const tip = point(1, 0);

    // Soft outer pink glow

    g.shadowColor = "#ff398f";
    g.shadowBlur = CONFIG.glow;

    g.fillStyle = "rgba(205,25,105,0.55)";
    g.fill(outline);

    g.shadowBlur = 0;

    // Dark overlap shadow

    g.shadowColor = "rgba(35,0,15,0.85)";
    g.shadowBlur = 7;
    g.shadowOffsetY = 2;

    // Opaque base prevents visible leaves
    // through the flower petals

    const gradient = g.createLinearGradient(
        base.x, base.y,
        tip.x, tip.y
    );

    gradient.addColorStop(0, "#35091f");
    gradient.addColorStop(0.13, "#790b3b");
    gradient.addColorStop(0.32, "#bc185d");
    gradient.addColorStop(0.58, "#e83d88");
    gradient.addColorStop(0.82, "#fa76b1");
    gradient.addColorStop(1, "#ffc3df");

    g.globalAlpha = CONFIG.petalOpacity;

    g.fillStyle = gradient;
    g.fill(outline);

    g.globalAlpha = 1;

    g.shadowBlur = 0;
    g.shadowOffsetY = 0;

    // Keep all surface details inside petal

    g.save();
    g.clip(outline);

    // =========================================
    // DIRECTIONAL SURFACE SHADING
    // =========================================

    const U = 22;
    const V = 12;

    for (let i = 0; i < U; i++) {

        for (let j = 0; j < V; j++) {

            const u = (i + 0.5) / U;
            const v = (j + 0.5) / V * 2 - 1;

            const light = getLight(
                u, v, index, flower, bloom
            );

            const corners = [
                point(i / U, j / V * 2 - 1),
                point((i + 1) / U, j / V * 2 - 1),
                point((i + 1) / U, (j + 1) / V * 2 - 1),
                point(i / U, (j + 1) / V * 2 - 1)
            ];

            g.beginPath();

            g.moveTo(
                corners[0].x,
                corners[0].y
            );

            for (let k = 1; k < 4; k++) {

                g.lineTo(
                    corners[k].x,
                    corners[k].y
                );
            }

            g.closePath();

            if (light > 0.58) {

                const alpha =
                    (light - 0.58) * 0.46;

                g.fillStyle =
                    `rgba(255,210,235,${alpha})`;

            } else {

                const alpha =
                    (0.58 - light) * 0.65;

                g.fillStyle =
                    `rgba(55,0,25,${alpha})`;
            }

            g.fill();
        }
    }

    // =========================================
    // LUMINOUS SILK FILAMENTS
    // =========================================

    g.lineCap = "round";

    for (
        let k = 0;
        k <= CONFIG.filamentCount;
        k++
    ) {

        const v =
            k / CONFIG.filamentCount * 2 - 1;

        const light = getLight(
            0.55, v, index, flower, bloom
        );

        const brightness =
            CONFIG.filamentBrightness *
            (0.25 + r() * 0.75) *
            (0.5 + light * 0.5);

        g.beginPath();

        trace(v, 55);

        const threadGradient =
            g.createLinearGradient(
                base.x, base.y,
                tip.x, tip.y
            );

        threadGradient.addColorStop(
            0,
            "rgba(255,120,180,0.04)"
        );

        threadGradient.addColorStop(
            0.35,
            `rgba(255,160,210,${brightness * 0.6})`
        );

        threadGradient.addColorStop(
            0.75,
            `rgba(255,215,235,${brightness})`
        );

        threadGradient.addColorStop(
            1,
            `rgba(255,245,250,${brightness * 1.2})`
        );

        g.strokeStyle = threadGradient;

        g.lineWidth =
            0.28 + r() * 0.38;

        g.stroke();
    }

    // Additional bright silk strands

    for (let k = 0; k < 18; k++) {

        const v = r() * 2 - 1;

        g.beginPath();

        trace(v, 60);

        g.strokeStyle =
            "rgba(255,225,240,0.24)";

        g.lineWidth = 0.65;

        g.stroke();
    }

    // Fine cross-weave texture

    for (let k = 1; k < 45; k++) {

        const u = k / 45;

        g.beginPath();

        for (let j = 0; j <= 32; j++) {

            const v = j / 16 - 1;
            const p = point(u, v);

            if (j === 0) {
                g.moveTo(p.x, p.y);
            } else {
                g.lineTo(p.x, p.y);
            }
        }

        g.strokeStyle =
            "rgba(255,195,225,0.055)";

        g.lineWidth = 0.3;

        g.stroke();
    }

    // Central petal vein

    g.beginPath();
    trace(0, 65);

    g.strokeStyle =
        "rgba(255,225,240,0.60)";

    g.lineWidth = 0.85;

    g.stroke();

    // Secondary natural veins

    for (const v of [-0.55, -0.25, 0.25, 0.55]) {

        g.beginPath();
        trace(v, 45);

        g.strokeStyle =
            "rgba(255,185,220,0.16)";

        g.lineWidth = 0.55;

        g.stroke();
    }

    // =========================================
    // NATURAL LILY SPOTS
    // =========================================

    for (let i = 0; i < CONFIG.spotCount; i++) {

        const u = 0.16 + r() * 0.59;
        const v = r() * 1.6 - 0.8;

        const p = point(u, v);

        const radius =
            (0.35 + r() * 0.95) * bloom;

        g.beginPath();

        g.ellipse(
            p.x,
            p.y,
            radius,
            radius * (1 + r() * 0.5),
            r() * PI,
            0,
            TAU
        );

        g.fillStyle =
            `rgba(91,0,37,${0.22 + r() * 0.30})`;

        g.fill();
    }

    // Tiny silk reflections

    for (let i = 0; i < 85; i++) {

        const u = 0.12 + r() * 0.82;
        const v = r() * 1.85 - 0.925;

        const p = point(u, v);

        g.beginPath();

        g.arc(
            p.x,
            p.y,
            0.15 + r() * 0.55,
            0,
            TAU
        );

        g.fillStyle =
            `rgba(255,235,247,${0.12 + r() * 0.42})`;

        g.fill();
    }

    g.restore();

    // =========================================
    // LUMINOUS PETAL OUTLINE
    // =========================================

    g.shadowColor = "#ff80bb";
    g.shadowBlur = 9;

    g.strokeStyle =
        "rgba(255,150,200,0.60)";

    g.lineWidth = 1.1;

    g.stroke(outline);

    g.shadowBlur = 0;

    g.strokeStyle =
        "rgba(255,225,240,0.52)";

    g.lineWidth = 0.45;

    g.stroke(outline);

    // Delicate edge silk hairs

    for (
        let i = 0;
        i < CONFIG.edgeHairCount;
        i++
    ) {

        const u = 0.10 + r() * 0.83;
        const side = r() > 0.5 ? 1 : -1;

        const p = point(u, side);
        const inner = point(u, side * 0.92);

        let dx = p.x - inner.x;
        let dy = p.y - inner.y;

        const magnitude =
            Math.hypot(dx, dy) || 1;

        dx /= magnitude;
        dy /= magnitude;

        const length =
            (1 + r() * 4.5) * bloom;

        g.beginPath();

        g.moveTo(p.x, p.y);

        g.quadraticCurveTo(
            p.x + dx * length * 0.5,
            p.y + dy * length * 0.5,

            p.x + dx * length,
            p.y + dy * length
        );

        g.strokeStyle =
            `rgba(255,210,235,${0.06 + r() * 0.19})`;

        g.lineWidth = 0.35;

        g.stroke();
    }

    g.restore();
}

// =============================================
// REALISTIC FLOWER CENTRE AND STAMENS
// =============================================

function drawCentre(g, flower, bloom) {

    g.save();

    function transform(p) {
        return project(orient(p, flower));
    }

    const origin = transform({
        x: 0,
        y: 0,
        z: 5
    });

    const radius = 22 * bloom;

    // Deep green and golden flower throat

    const throat = g.createRadialGradient(
        origin.x - 3,
        origin.y - 4,
        0,
        origin.x,
        origin.y,
        radius
    );

    throat.addColorStop(0, "#e1e7a1");
    throat.addColorStop(0.20, "#b8c86c");
    throat.addColorStop(0.45, "#78943b");
    throat.addColorStop(0.75, "#3b5421");
    throat.addColorStop(1, "rgba(45,0,20,0)");

    g.beginPath();

    g.arc(
        origin.x,
        origin.y,
        radius,
        0,
        TAU
    );

    g.fillStyle = throat;
    g.fill();

    // Six natural curved stamens

    for (let i = 0; i < 6; i++) {

        const angle = i * TAU / 6;

        const length =
            (67 + Math.sin(i * 2.4) * 11) *
            bloom;

        let tip;
        let previous;

        g.beginPath();

        for (let j = 0; j <= 36; j++) {

            const u = j / 36;

            let p = {
                x: 14 * u * u * bloom,

                y: -length * u,

                z: (
                    45 * u +
                    18 * Math.sin(PI * u)
                ) * bloom
            };

            p = rotateZ(p, angle);
            p = transform(p);

            if (j === 0) {
                g.moveTo(p.x, p.y);
            } else {
                g.lineTo(p.x, p.y);
            }

            previous = tip;
            tip = p;
        }

        g.lineCap = "round";

        g.strokeStyle = "#536326";
        g.lineWidth = 3.1 * bloom;
        g.stroke();

        g.strokeStyle = "#b8cb6b";
        g.lineWidth = 1.8 * bloom;
        g.stroke();

        g.strokeStyle =
            "rgba(255,255,205,0.7)";

        g.lineWidth = 0.65 * bloom;
        g.stroke();

        // Golden pollen anther

        g.save();

        g.translate(tip.x, tip.y);

        g.rotate(
            Math.atan2(
                tip.y - previous.y,
                tip.x - previous.x
            ) - PI / 2
        );

        const pollen =
            g.createLinearGradient(-5, 0, 5, 0);

        pollen.addColorStop(0, "#664019");
        pollen.addColorStop(0.25, "#ad762c");
        pollen.addColorStop(0.55, "#efc66b");
        pollen.addColorStop(0.75, "#dca84c");
        pollen.addColorStop(1, "#825020");

        g.beginPath();

        g.ellipse(
            0,
            0,
            3.8 * bloom,
            9.5 * bloom,
            0.12,
            0,
            TAU
        );

        g.fillStyle = pollen;
        g.fill();

        g.restore();
    }

    // Central pistil

    let tip;

    g.beginPath();

    for (let j = 0; j <= 35; j++) {

        const u = j / 35;

        const p = transform({
            x: -10 * u * bloom,
            y: -50 * u * bloom,
            z: 65 * u * bloom
        });

        if (j === 0) {
            g.moveTo(p.x, p.y);
        } else {
            g.lineTo(p.x, p.y);
        }

        tip = p;
    }

    g.strokeStyle = "#a9c56b";
    g.lineWidth = 2.8 * bloom;
    g.stroke();

    g.strokeStyle = "#d6e6a2";
    g.lineWidth = 0.8 * bloom;
    g.stroke();

    g.beginPath();

    g.arc(
        tip.x,
        tip.y,
        4.5 * bloom,
        0,
        TAU
    );

    g.fillStyle = "#dce6a7";
    g.fill();

    g.restore();
}

// =============================================
// OPTIMIZED FLOWER SPRITE CACHE
// =============================================

const SPRITE_SIZE = 500;

function createFlowerSprite(flower, bloom) {

    const frame = Math.round(
        bloom * CONFIG.bloomFrames
    );

    const key =
        `${flower.id}-${frame}-${seed}`;

    if (flowerCache.has(key)) {
        return flowerCache.get(key);
    }

    const resolution = 1.5;

    const sprite =
        document.createElement("canvas");

    sprite.width =
        SPRITE_SIZE * resolution;

    sprite.height =
        SPRITE_SIZE * resolution;

    const g = sprite.getContext("2d");

    g.scale(resolution, resolution);

    g.translate(
        SPRITE_SIZE / 2,
        SPRITE_SIZE / 2
    );

    const actualBloom = Math.max(
        0.04,
        frame / CONFIG.bloomFrames
    );

    // Render rear petals first

    const order = [];

    for (let i = 0; i < 6; i++) {

        let depth = 0;

        for (const u of [0.25, 0.5, 0.75]) {

            depth += worldPoint(
                u, 0, i,
                flower,
                actualBloom
            ).z;
        }

        order.push({
            index: i,
            depth: depth / 3
        });
    }

    order.sort(
        (a, b) => a.depth - b.depth
    );

    for (const p of order) {

        drawPetal(
            g,
            p.index,
            flower,
            actualBloom
        );
    }

    drawCentre(
        g,
        flower,
        actualBloom
    );

    // Limit memory usage

    if (flowerCache.size >= 15) {

        const oldest =
            flowerCache.keys().next().value;

        flowerCache.delete(oldest);
    }

    flowerCache.set(key, sprite);

    return sprite;
}

function drawFlower(flower, bloom) {

    const sprite =
        createFlowerSprite(flower, bloom);

    ctx.save();

    ctx.translate(flower.x, flower.y);

    ctx.rotate(
        Math.sin(
            time * 0.65 + flower.id
        ) * CONFIG.swayAmount
    );

    ctx.scale(
        flower.size,
        flower.size
    );

    ctx.drawImage(
        sprite,

        -SPRITE_SIZE / 2,
        -SPRITE_SIZE / 2,

        SPRITE_SIZE,
        SPRITE_SIZE
    );

    ctx.restore();
}

// =============================================
// NATURAL GREEN LEAVES
// =============================================

function drawLeaf(x, y, angle, scale) {

    ctx.save();

    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);

    function point(u, v) {

        const width =
            26 * Math.pow(
                Math.max(0, Math.sin(PI * u)),
                0.83
            );

        return {
            x: 175 * u,

            y:
                -38 * u * u +
                v * width
        };
    }

    const outline = new Path2D();

    for (let j = 0; j <= 45; j++) {

        const p = point(j / 45, -1);

        if (j === 0) {
            outline.moveTo(p.x, p.y);
        } else {
            outline.lineTo(p.x, p.y);
        }
    }

    for (let j = 45; j >= 0; j--) {

        const p = point(j / 45, 1);

        outline.lineTo(p.x, p.y);
    }

    outline.closePath();

    const gradient =
        ctx.createLinearGradient(
            0, -50,
            0, 25
        );

    gradient.addColorStop(0, "#a1c16b");
    gradient.addColorStop(0.28, "#628c43");
    gradient.addColorStop(0.55, "#345d30");
    gradient.addColorStop(0.80, "#183c24");
    gradient.addColorStop(1, "#071c11");

    ctx.fillStyle = gradient;
    ctx.fill(outline);

    ctx.strokeStyle =
        "rgba(150,205,105,0.35)";

    ctx.lineWidth = 0.75;

    ctx.stroke(outline);

    ctx.clip(outline);

    // Fine longitudinal leaf threads

    for (let k = -24; k <= 24; k++) {

        ctx.beginPath();

        for (let j = 0; j <= 40; j++) {

            const p = point(
                j / 40,
                k / 24
            );

            if (j === 0) {
                ctx.moveTo(p.x, p.y);
            } else {
                ctx.lineTo(p.x, p.y);
            }
        }

        ctx.strokeStyle =
            k === 0
                ? "rgba(215,240,160,0.75)"
                : "rgba(165,210,120,0.13)";

        ctx.lineWidth =
            k === 0 ? 1.1 : 0.35;

        ctx.stroke();
    }

    // Secondary branching veins

    for (let k = 1; k < 10; k++) {

        const u = k / 11;

        const center = point(u, 0);

        for (const side of [-1, 1]) {

            const edge = point(
                Math.min(0.98, u + 0.13),
                side
            );

            ctx.beginPath();

            ctx.moveTo(
                center.x,
                center.y
            );

            ctx.quadraticCurveTo(
                center.x + 15,
                center.y + side * 6,
                edge.x,
                edge.y
            );

            ctx.strokeStyle =
                "rgba(190,225,140,0.15)";

            ctx.lineWidth = 0.5;

            ctx.stroke();
        }
    }

    ctx.restore();
}

// =============================================
// CURVED STEMS
// =============================================

function bezierPoint(p0, p1, p2, p3, t) {

    const u = 1 - t;

    return {
        x:
            u ** 3 * p0.x +
            3 * u * u * t * p1.x +
            3 * u * t * t * p2.x +
            t ** 3 * p3.x,

        y:
            u ** 3 * p0.y +
            3 * u * u * t * p1.y +
            3 * u * t * t * p2.y +
            t ** 3 * p3.y
    };
}

function drawStem(flower, index) {

    const p0 = {
        x: index * 5 - 5,
        y: 300
    };

    const p1 = {
        x: flower.x * 0.15,
        y: 160
    };

    const p2 = {
        x: flower.x * 0.92,
        y: flower.y + 110
    };

    const p3 = {
        x: flower.x,
        y: flower.y
    };

    ctx.save();

    ctx.beginPath();

    ctx.moveTo(p0.x, p0.y);

    ctx.bezierCurveTo(
        p1.x, p1.y,
        p2.x, p2.y,
        p3.x, p3.y
    );

    ctx.lineCap = "round";

    ctx.strokeStyle = "#081b11";
    ctx.lineWidth = 9;
    ctx.stroke();

    ctx.strokeStyle = "#345e31";
    ctx.lineWidth = 5.5;
    ctx.stroke();

    ctx.strokeStyle = "#70974e";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle =
        "rgba(175,210,115,0.65)";

    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.restore();

    // Attach leaves directly to stems

    const positions =
        index === 2
            ? [0.25, 0.52]
            : [0.24, 0.43, 0.62];

    positions.forEach((u, i) => {

        const p = bezierPoint(
            p0, p1, p2, p3, u
        );

        let angle;

        if (index === 0) {

            angle =
                i % 2 === 0
                    ? 3.55
                    : 3.95;

        } else if (index === 1) {

            angle =
                i % 2 === 0
                    ? -0.42
                    : -0.85;

        } else {

            angle =
                i % 2 === 0
                    ? 3.65
                    : -0.55;
        }

        drawLeaf(
            p.x,
            p.y,
            angle,
            0.75 + u * 0.22
        );
    });
}

// =============================================
// CINEMATIC FLOATING PARTICLES
// =============================================

function createParticles() {

    particles.length = 0;

    const r = rng(seed + 800);

    for (
        let i = 0;
        i < CONFIG.particleCount;
        i++
    ) {

        particles.push({
            x: r(),
            y: r(),

            size:
                0.35 + r() * 1.45,

            speed:
                0.002 + r() * 0.007,

            phase:
                r() * TAU
        });
    }
}

function drawParticles() {

    ctx.save();

    for (const p of particles) {

        const x =
            p.x * W +
            Math.sin(
                time * 0.35 + p.phase
            ) * 22;

        const y =
            ((p.y - time * p.speed) % 1 + 1)
            % 1 * H;

        const alpha =
            0.025 +
            0.22 *
            (
                0.5 +
                0.5 *
                Math.sin(
                    time * 0.8 + p.phase
                )
            );

        ctx.beginPath();

        ctx.arc(
            x, y,
            p.size,
            0,
            TAU
        );

        ctx.fillStyle =
            `rgba(255,165,210,${alpha})`;

        ctx.fill();
    }

    ctx.restore();
}

// =============================================
// IMPROVED BOUQUET COMPOSITION
// =============================================

const flowerLayout = [

    {
        id: 0,

        x: -205,
        y: -155,

        size: 1.08,

        rx: 0.16,
        ry: -0.24,
        rz: -0.28
    },

    {
        id: 1,

        x: 205,
        y: -75,

        size: 0.99,

        rx: 0.32,
        ry: 0.32,
        rz: 0.35
    },

    {
        id: 2,

        x: -20,
        y: 95,

        size: 0.88,

        rx: -0.24,
        ry: -0.12,
        rz: -0.12
    }
];

// =============================================
// BACKGROUND LIGHTING
// =============================================

function drawBackground() {

    ctx.fillStyle = "#000000";

    ctx.fillRect(
        0, 0, W, H
    );

    const glow = ctx.createRadialGradient(
        W * 0.5,
        H * 0.38,
        0,

        W * 0.5,
        H * 0.38,
        Math.min(W, H) * 0.57
    );

    glow.addColorStop(
        0,
        "rgba(45,5,24,0.42)"
    );

    glow.addColorStop(
        0.45,
        "rgba(25,2,15,0.18)"
    );

    glow.addColorStop(
        1,
        "rgba(0,0,0,0)"
    );

    ctx.fillStyle = glow;

    ctx.fillRect(
        0, 0, W, H
    );
}

// =============================================
// COMPLETE SCENE
// =============================================

function render() {

    if (!W || !H) return;

    drawBackground();
    drawParticles();

    const scale =
        Math.min(
            W / 900,
            H / 870
        ) * CONFIG.bouquetScale;

    ctx.save();

    ctx.translate(
        W / 2,
        H * 0.40
    );

    ctx.scale(
        scale,
        scale
    );

    const flowers = flowerLayout.map(
        (flower, i) => ({
            ...flower,

            x:
                flower.x +
                Math.sin(
                    time * 0.65 + i
                ) * 4,

            y:
                flower.y +
                Math.cos(
                    time * 0.50 + i
                ) * 2
        })
    );

    // Draw stems and leaves first

    flowers.forEach((flower, i) => {

        drawStem(flower, i);
    });

    // Draw flower heads with staggered bloom

    flowers.forEach((flower, i) => {

        const progress = smooth(
            (
                time -
                bloomStart -
                i * 0.4
            ) / CONFIG.bloomDuration
        );

        const bloom =
            0.04 + progress * 0.96;

        drawFlower(flower, bloom);
    });

    ctx.restore();
}

// =============================================
// RESPONSIVE CANVAS
// =============================================

function resize() {

    DPR = Math.min(
        window.devicePixelRatio || 1,
        2
    );

    W =
        canvas.clientWidth ||
        window.innerWidth;

    H =
        canvas.clientHeight ||
        window.innerHeight;

    canvas.width =
        Math.round(W * DPR);

    canvas.height =
        Math.round(H * DPR);

    ctx.setTransform(
        DPR, 0,
        0, DPR,
        0, 0
    );

    render();
}

// =============================================
// ANIMATION ENGINE
// =============================================

let last = performance.now();
let lastRender = 0;

function animate(now) {

    const dt = Math.min(
        0.1,
        (now - last) / 1000
    );

    last = now;

    if (!paused) {

        time += dt;

        if (now - lastRender >= 16) {

            render();

            lastRender = now;
        }
    }

    requestAnimationFrame(animate);
}

// =============================================
// BUTTON CONTROLS
// =============================================

function findButton(ids, labels) {

    for (const id of ids) {

        const element =
            document.getElementById(id);

        if (element) {
            return element;
        }
    }

    return Array.from(
        document.querySelectorAll("button")
    ).find(button =>
        labels.includes(
            button.textContent.trim().toLowerCase()
        )
    );
}

const pauseButton = findButton(
    ["pause", "pauseBtn"],
    ["pause", "resume"]
);

const bloomButton = findButton(
    ["newFlower", "bloomBtn", "generateBtn"],
    ["bloom again", "generate again"]
);

const fullscreenButton = findButton(
    ["fullscreen", "fullscreenBtn"],
    ["fullscreen", "full screen"]
);

const saveButton = findButton(
    ["saveImage", "saveBtn"],
    ["save image"]
);

// Pause and resume

if (pauseButton) {

    pauseButton.onclick = function () {

        paused = !paused;

        this.textContent =
            paused ? "Resume" : "Pause";
    };
}

// Bloom again

if (bloomButton) {

    bloomButton.onclick = function () {

        seed++;

        bloomStart = time;

        paused = false;

        flowerCache.clear();

        createParticles();

        if (pauseButton) {

            pauseButton.textContent =
                "Pause";
        }

        render();
    };
}

// Fullscreen

if (fullscreenButton) {

    fullscreenButton.onclick =
        async function () {

            try {

                if (!document.fullscreenElement) {

                    await document.documentElement
                        .requestFullscreen();

                } else {

                    await document.exitFullscreen();
                }

            } catch (error) {

                console.warn(
                    "Fullscreen unavailable",
                    error
                );
            }
        };
}

// Save image

if (saveButton) {

    saveButton.onclick = function () {

        canvas.toBlob(function (blob) {

            if (!blob) return;

            const url =
                URL.createObjectURL(blob);

            const link =
                document.createElement("a");

            link.download =
                "Digital-Lily-Version-7.png";

            link.href = url;

            link.click();

            setTimeout(function () {

                URL.revokeObjectURL(url);

            }, 1000);

        }, "image/png");
    };
}

// =============================================
// START VERSION 7
// =============================================

createParticles();

window.addEventListener(
    "resize",
    resize
);

document.addEventListener(
    "fullscreenchange",
    resize
);

resize();

requestAnimationFrame(animate);

console.log(
    "Version 7 - Cinematic Silk Lily Garden loaded."
);



// =============================================
// VERSION 8 - NATURAL GROWTH ANIMATION
// Paste below the complete Version 7 code
// =============================================

const V8 = {
    duration: 10,
    stemDuration: 2.5,
    leafDuration: 1.4,
    budStart: 2.5,
    petalStart: 3.5,
    petalDuration: 3.5,
    flowerDelay: 0.35,
    swayStrength: 3
};

// =============================================
// ANIMATION UTILITIES
// =============================================

function v8Progress(t, start, duration) {

    return smooth(
        (t - start) / duration
    );
}

function v8Mix(a, b, t) {

    return a + (b - a) * t;
}

// Preserve the original Version 7 functions

const v7PetalSurface = petalSurface;
const v7DrawLeaf = drawLeaf;
const v7DrawCentre = drawCentre;

// =============================================
// INDIVIDUAL PETAL UNFOLDING
// =============================================

petalSurface = function (
    u, v, index, bloom
) {

    const delay = index * 0.045;

    const opening = smooth(
        (bloom - delay) / (1 - delay)
    );

    const p = v7PetalSurface(
        u,
        v,
        index,
        Math.max(0.04, opening)
    );

    // Extra curvature while opening

    const curl =
        Math.sin(opening * Math.PI) *
        Math.sin(u * Math.PI) *
        12;

    p.z += curl;

    return p;
};

// =============================================
// GRADUAL FLOWER CENTRE REVEAL
// =============================================

drawCentre = function (
    g, flower, bloom
) {

    const progress = smooth(
        (bloom - 0.25) / 0.75
    );

    if (progress <= 0) return;

    g.save();

    g.globalAlpha = progress;

    v7DrawCentre(
        g,
        flower,
        Math.max(0.04, progress)
    );

    g.restore();
};

// =============================================
// NATURAL LEAF UNFOLDING
// =============================================

function v8DrawGrowingLeaf(
    x,
    y,
    angle,
    size,
    progress
) {

    if (progress <= 0.001) return;

    const growth = smooth(progress);

    ctx.save();

    ctx.translate(x, y);

    ctx.rotate(
        angle +
        (1 - growth) * 0.65
    );

    ctx.scale(
        size * growth,
        size * (0.12 + growth * 0.88)
    );

    ctx.globalAlpha = Math.min(
        1,
        growth * 3
    );

    v7DrawLeaf(0, 0, 0, 1);

    ctx.restore();
}

// =============================================
// STEM CONTROL POINTS
// =============================================

function v8StemPoints(flower, index) {

    return [

        {
            x: index * 5 - 5,
            y: 300
        },

        {
            x: flower.x * 0.15,
            y: 160
        },

        {
            x: flower.x * 0.92,
            y: flower.y + 110
        },

        {
            x: flower.x,
            y: flower.y
        }
    ];
}

// =============================================
// NATURAL STEM GROWTH
// =============================================

function v8DrawGrowingStem(
    flower,
    index,
    elapsed
) {

    const delay = index * 0.18;

    const growth = v8Progress(
        elapsed,
        delay,
        V8.stemDuration
    );

    if (growth <= 0.001) return;

    const points = v8StemPoints(
        flower,
        index
    );

    const [p0, p1, p2, p3] = points;

    ctx.save();

    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();

    ctx.moveTo(p0.x, p0.y);

    const steps = 80;

    // Reveal the curved stem gradually

    for (let j = 1; j <= steps; j++) {

        const t =
            j / steps * growth;

        const p = bezierPoint(
            p0, p1, p2, p3, t
        );

        ctx.lineTo(p.x, p.y);
    }

    // Dark outer stem

    ctx.strokeStyle = "#081b11";
    ctx.lineWidth = 9;
    ctx.stroke();

    // Main green stem

    ctx.strokeStyle = "#345e31";
    ctx.lineWidth = 5.5;
    ctx.stroke();

    // Directional highlight

    ctx.strokeStyle = "#70974e";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle =
        "rgba(175,210,115,0.65)";

    ctx.lineWidth = 0.65;
    ctx.stroke();

    ctx.restore();

    // =========================================
    // LEAVES EMERGE FROM THE GROWING STEM
    // =========================================

    const positions =
        index === 2
            ? [0.25, 0.52]
            : [0.24, 0.43, 0.62];

    positions.forEach((u, i) => {

        // Leaf cannot appear before its stem

        if (growth < u) return;

        const p = bezierPoint(
            p0, p1, p2, p3, u
        );

        const leafStart =
            delay + 0.65 + u * 2.1;

        const leafGrowth = v8Progress(
            elapsed,
            leafStart,
            V8.leafDuration
        );

        let angle;

        if (index === 0) {

            angle =
                i % 2 === 0
                    ? 3.55
                    : 3.95;

        } else if (index === 1) {

            angle =
                i % 2 === 0
                    ? -0.42
                    : -0.85;

        } else {

            angle =
                i % 2 === 0
                    ? 3.65
                    : -0.55;
        }

        v8DrawGrowingLeaf(
            p.x,
            p.y,
            angle,
            0.75 + u * 0.22,
            leafGrowth
        );
    });
}

// =============================================
// REALISTIC CLOSED PINK FLOWER BUD
// =============================================

function v8DrawBud(
    flower,
    growth,
    opacity
) {

    if (
        growth <= 0.001 ||
        opacity <= 0.001
    ) return;

    ctx.save();

    ctx.translate(
        flower.x,
        flower.y
    );

    ctx.rotate(flower.rz * 0.5);

    ctx.scale(
        flower.size * growth,
        flower.size * growth
    );

    ctx.globalAlpha = opacity;

    // Bud silhouette

    const bud = new Path2D();

    bud.moveTo(0, 8);

    bud.bezierCurveTo(
        -38, -15,
        -38, -65,
        -5, -105
    );

    bud.bezierCurveTo(
        28, -78,
        42, -20,
        0, 8
    );

    bud.closePath();

    const gradient =
        ctx.createLinearGradient(
            -30, 0,
            30, -90
        );

    gradient.addColorStop(
        0, "#410b26"
    );

    gradient.addColorStop(
        0.3, "#8e164d"
    );

    gradient.addColorStop(
        0.65, "#e54b91"
    );

    gradient.addColorStop(
        1, "#ffc5e1"
    );

    ctx.shadowColor = "#ff559f";
    ctx.shadowBlur = 10;

    ctx.fillStyle = gradient;
    ctx.fill(bud);

    ctx.shadowBlur = 0;

    // Silk texture inside the bud

    ctx.save();
    ctx.clip(bud);

    for (let i = -25; i <= 25; i++) {

        ctx.beginPath();

        ctx.moveTo(0, 8);

        ctx.quadraticCurveTo(
            i * 1.7,
            -48,
            -5,
            -105
        );

        ctx.strokeStyle =
            "rgba(255,220,240,0.18)";

        ctx.lineWidth = 0.45;

        ctx.stroke();
    }

    ctx.restore();

    // Soft pink outline

    ctx.strokeStyle =
        "rgba(255,190,220,0.65)";

    ctx.lineWidth = 0.8;

    ctx.stroke(bud);

    // Green base of the bud

    const baseGradient =
        ctx.createLinearGradient(
            -15, 0,
            15, 0
        );

    baseGradient.addColorStop(
        0, "#193c20"
    );

    baseGradient.addColorStop(
        0.5, "#75994a"
    );

    baseGradient.addColorStop(
        1, "#244c29"
    );

    ctx.beginPath();

    ctx.moveTo(0, 12);

    ctx.quadraticCurveTo(
        -20, 0,
        -17, -22
    );

    ctx.quadraticCurveTo(
        0, -8,
        17, -22
    );

    ctx.quadraticCurveTo(
        20, 0,
        0, 12
    );

    ctx.fillStyle = baseGradient;

    ctx.fill();

    ctx.restore();
}

// =============================================
// CINEMATIC FLOWER REVEAL
// =============================================

function v8DrawBloom(
    flower,
    index,
    elapsed
) {

    const delay =
        index * V8.flowerDelay;

    const budGrowth = v8Progress(
        elapsed,
        V8.budStart + delay,
        1.1
    );

    const opening = v8Progress(
        elapsed,
        V8.petalStart + delay,
        V8.petalDuration
    );

    // Bud gradually disappears
    // as the flower opens

    const budOpacity =
        1 - smooth(opening / 0.42);

    v8DrawBud(
        flower,
        budGrowth,
        budOpacity
    );

    if (opening <= 0.001) return;

    ctx.save();

    ctx.globalAlpha = smooth(
        opening / 0.35
    );

    const bloom =
        0.04 + opening * 0.96;

    drawFlower(
        flower,
        bloom
    );

    ctx.restore();
}

// =============================================
// FINAL CINEMATIC LIGHTING
// =============================================

function v8DrawFinalGlow(
    flower,
    elapsed
) {

    const reveal = v8Progress(
        elapsed,
        5.5,
        3
    );

    if (reveal <= 0) return;

    ctx.save();

    const pulse =
        0.92 +
        Math.sin(
            time * 0.65 + flower.id
        ) * 0.08;

    const radius =
        205 * flower.size;

    const light =
        ctx.createRadialGradient(
            flower.x,
            flower.y,
            10,
            flower.x,
            flower.y,
            radius
        );

    light.addColorStop(
        0,
        `rgba(255,50,130,${0.08 * reveal * pulse})`
    );

    light.addColorStop(
        0.5,
        `rgba(255,65,145,${0.045 * reveal})`
    );

    light.addColorStop(
        1,
        "rgba(255,50,130,0)"
    );

    ctx.fillStyle = light;

    ctx.beginPath();

    ctx.arc(
        flower.x,
        flower.y,
        radius,
        0,
        TAU
    );

    ctx.fill();

    ctx.restore();
}

// =============================================
// VERSION 8 COMPLETE SCENE
// =============================================

function renderVersion8() {

    if (!W || !H) return;

    const elapsed = Math.max(
        0,
        time - bloomStart
    );

    drawBackground();

    // Gradual particle reveal

    ctx.save();

    ctx.globalAlpha = v8Progress(
        elapsed,
        1,
        7
    );

    drawParticles();

    ctx.restore();

    // Slightly more top spacing

    const scale = Math.min(
        W / 900,
        H / 900
    ) * CONFIG.bouquetScale;

    ctx.save();

    ctx.translate(
        W / 2,
        H * 0.41
    );

    ctx.scale(
        scale,
        scale
    );

    const sway = v8Progress(
        elapsed,
        6,
        3
    );

    const flowers = flowerLayout.map(
        (flower, i) => ({

            ...flower,

            x:
                flower.x +
                Math.sin(
                    time * 0.65 + i
                ) *
                V8.swayStrength *
                sway,

            y:
                flower.y +
                Math.cos(
                    time * 0.5 + i
                ) *
                2 *
                sway
        })
    );

    // Stage 1 and 2:
    // Grow stems and leaves

    flowers.forEach((flower, i) => {

        v8DrawGrowingStem(
            flower,
            i,
            elapsed
        );
    });

    // Stage 3:
    // Soft background illumination

    flowers.forEach(flower => {

        v8DrawFinalGlow(
            flower,
            elapsed
        );
    });

    // Stage 4 and 5:
    // Bud formation and petal unfolding

    flowers.forEach((flower, i) => {

        v8DrawBloom(
            flower,
            i,
            elapsed
        );
    });

    ctx.restore();
}

// =============================================
// VERSION 8 PERFORMANCE SETTINGS
// =============================================

// Preserve Version 7 petal quality

CONFIG.filamentCount = 155;
CONFIG.filamentBrightness = 0.38;
CONFIG.petalOpacity = 1;
CONFIG.glow = 17;

// Reduce expensive intermediate renders

CONFIG.bloomFrames = 20;

// =============================================
// ACTIVATE VERSION 8
// =============================================

// Replace the old rendering engine
// without creating another animation loop

render = renderVersion8;

flowerCache.clear();

bloomStart = time;

paused = false;

if (pauseButton) {

    pauseButton.textContent = "Pause";
}

render();

console.log(
    "Version 8 - Natural Growth Animation loaded."
);

// =============================================
// END OF VERSION 8
// =============================================
