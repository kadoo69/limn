/** One rectangle of page, placed in CSS pixels. */
export const VERTEX = `#version 300 es
uniform vec4 place;
uniform vec2 page;
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 at = (place.xy + uv * place.zw) / page;
  gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
}`;

/**
 * Ink in paper. Paper is a mat of fibres, and wet ink runs further along a fibre than across it, so the edge of a stain is
 * the distance to the letter bent by the fibres under it. Sinking runs that forward: wet, spread, soaked up. Rising runs
 * it back, a place at a time in reading order, with the light just ahead of the ink.
 */
export const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 colour;
uniform sampler2D letters;
uniform sampler2D field;
uniform vec4 place;
uniform float size;
uniform float time;
uniform float rising;
uniform float left;
uniform vec3 light;
uniform vec3 ink;
uniform vec3 wash;
uniform vec3 pen;
uniform vec3 glow;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float strand(vec2 p, float angle, float seed) {
  float c = cos(angle), s = sin(angle);
  vec2 q = vec2(c * p.x + s * p.y, c * p.y - s * p.x);
  q.y += 2.4 * noise(vec2(q.x / 26.0, seed));
  return smoothstep(0.52, 0.94, noise(vec2(q.x / 21.0, q.y / 1.25) + seed));
}
float soft(float lod) {
  if (lod < 0.05) return texture(letters, uv).a;
  vec2 r = exp2(lod) * 0.55 / vec2(textureSize(letters, 0));
  return 0.2 * (textureLod(letters, uv, lod).a + textureLod(letters, uv + r * vec2(0.9, 0.4), lod).a + textureLod(letters, uv + r * vec2(-0.4, 0.9), lod).a
    + textureLod(letters, uv + r * vec2(-0.9, -0.4), lod).a + textureLod(letters, uv + r * vec2(0.4, -0.9), lod).a);
}

void main() {
  vec2 p = place.xy + uv * place.zw;
  vec2 here = texture(field, uv).rg;
  float scale = clamp(size / 42.0, 0.5, 1.2);
  float fibre = max(strand(p, 0.35, 3.0), max(strand(p, 1.45, 17.0), strand(p, 2.55, 41.0)));
  float grain = 0.6 * noise(p / 2.1) + 0.4 * noise(p / 7.0);
  float reach = here.r * (1.25 - 0.9 * fibre) + 1.2 * (grain - 0.5);
  vec3 tint;
  float body;
  float halo = 0.0;

  if (rising < 0.5) {
    float t = clamp(time * 1.2 - here.g * 0.2, 0.0, 1.0);
    float wet = sin(3.14159 * clamp(t * 1.1, 0.0, 1.0));
    float r = 0.01 + 5.6 * scale * smoothstep(0.0, 0.72, t);
    // Ink thins as it travels, and gathers a little at the edge where it stops.
    float spread = clamp(1.0 - reach / r, 0.0, 1.0);
    float stain = (0.5 * pow(spread, 0.75) + 0.16 * smoothstep(0.0, 0.16, spread) * (1.0 - smoothstep(0.16, 0.5, spread))) * smoothstep(0.0, 0.25, t);
    float letter = soft(3.4 * smoothstep(0.1, 0.95, t)) * mix(1.0, 0.82, smoothstep(0.0, 0.4, t));
    body = letter + stain * (1.0 - letter);
    float soaked = smoothstep(grain * 0.42, grain * 0.42 + 0.58, (t - 0.26) / 0.74);
    body *= 1.0 - soaked;
    // What is left deep in the page while a book is being looked for.
    body = max(body, soft(3.0) * 0.1 * smoothstep(0.5, 1.0, t)) * left;
    tint = mix(ink, wash, clamp(0.35 * t + 0.6 * smoothstep(0.0, r, here.r), 0.0, 1.0));
    halo = 0.06 * exp(-here.r / (12.0 * scale)) * wet;
    colour = vec4(wash * halo, halo);
  } else {
    float t = clamp((time * 1.28 - here.g) / 0.28, 0.0, 1.0);
    float r = 0.01 + 4.6 * scale * (1.0 - smoothstep(0.15, 0.9, t));
    float spread = clamp(1.0 - reach / r, 0.0, 1.0);
    float letter = soft(2.8 * (1.0 - smoothstep(0.0, 0.62, t)));
    float up = smoothstep(grain * 0.4, grain * 0.4 + 0.6, t * 1.1);
    body = max(letter * up, 0.34 * pow(spread, 0.8) * up * (1.0 - smoothstep(0.5, 0.95, t))) * left;
    tint = mix(mix(glow, pen, smoothstep(0.0, 0.3, t)), ink, smoothstep(0.34, 0.96, t));
    vec2 away = (p - light.xy) / vec2(1.25, 1.0);
    halo = light.z * (0.24 * exp(-dot(away, away) / (1100.0 * scale)) + 0.15 * exp(-dot(away, away) / (6400.0 * scale))) * (0.86 + 0.28 * grain);
    // The glow is gone before it reaches the edge of the area being drawn.
    vec2 edge = min(p - place.xy, place.xy + place.zw - p);
    halo *= smoothstep(0.0, 42.0, min(edge.x, edge.y));
    colour = vec4(glow * halo, halo);
  }
  body = clamp(body, 0.0, 1.0);
  colour = vec4(tint * body, body) + colour * (1.0 - body);
}`;
