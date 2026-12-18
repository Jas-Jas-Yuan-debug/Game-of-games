import { THREE } from './vendor.js';

const surfaces = new Map([
  ['Grounds • Highland grasses', 'grass'],
  ['Grounds • Packed earth', 'earth'],
  ['Access | packed gravel', 'earth'],
  ['Ravine | schist, heather and trodden gravel', 'ravine']
]);

export async function loadGroundDetail(renderer) {
  try {
    const tile = await new THREE.TextureLoader().loadAsync('./assets/detail/ground-grain.jpg');
    // Three independent linear signals. The green of the game landscape comes
    // from the authored material, including its wide-scale changes in colour.
    tile.colorSpace = THREE.NoColorSpace;
    tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
    tile.minFilter = THREE.LinearMipmapLinearFilter;
    tile.magFilter = THREE.LinearFilter;
    tile.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return tile;
  } catch (error) {
    console.warn('Ground detail texture could not be loaded.', error);
    return null;
  }
}

// Keep the old terrain's low-frequency grass colour. Its aerial photograph
// also contains individual pale stones, which would span a boot at the 14 m
// authoring scale. The close tile supplies those smaller features instead.
const macroColour = THREE.ShaderChunk.map_fragment.replace(
  'vec4 sampledDiffuseColor = texture2D( map, vMapUv );',
  [
    'vec4 sampledDiffuseColor = texture2D(map, vMapUv);',
    'if (highlandAmount > 0.0) {',
    '  vec4 landscapeColour = textureLod(map, vMapUv, 4.7);',
    '  sampledDiffuseColor.rgb = mix(sampledDiffuseColor.rgb, landscapeColour.rgb, 0.93 * highlandAmount);',
    '}'
  ].join('\n')
);

const applyGrain = `
  // Use metres in the scene and the actual triangle inclination. Planar map
  // coordinates from the original 14 m terrain swatch stretch on steep banks.
  if (highlandAmount > 0.0) {
    vec3 extent = abs(normalize(cross(dFdx(highlandPoint), dFdy(highlandPoint))));
    vec3 weights = extent * extent;
    weights /= max(dot(weights, vec3(1.0)), 0.0001);
    vec3 samplePoint = highlandPoint * 0.77;
    vec3 grain = weights.x * texture2D(highlandGrain, samplePoint.zy + vec2(.19, .38)).rgb
               + weights.y * texture2D(highlandGrain, samplePoint.xz).rgb
               + weights.z * texture2D(highlandGrain, samplePoint.xy + vec2(.61, .23)).rgb;
    float turf = TURF_WEIGHT;
    float relief = mix(grain.g, grain.r, turf) - 0.5;
    float hue = (grain.b - 0.5) * turf;
    highlandRelief = relief * highlandAmount;
    diffuseColor.rgb *= vec3(1.0) + highlandAmount * (
      vec3(1.62 * relief) + vec3(-0.15, 0.07, -0.13) * hue
    );
  }
`;

const groundNormal = [
  'vec3 groundGeometricNormal = normal;',
  '#include <normal_fragment_maps>',
  'if (highlandAmount > 0.0) {',
  '  normal = normalize(mix(normal, groundGeometricNormal, KEEP_MACRO_NORMAL * highlandAmount));',
  // Derivatives of the same filtered height detail supply a two-millimetre
  // relief in view space without another texture lookup.
  '  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);',
  '  vec3 rx = cross(dy, normal), ry = cross(normal, dx);',
  '  float det = dot(dx, rx);',
  '  vec3 gradient = sign(det) * (dFdx(highlandRelief) * rx + dFdy(highlandRelief) * ry);',
  '  normal = normalize(max(abs(det), 0.00000001) * normal - 0.0021 * gradient);',
  '}'
].join('\n');

export function installGroundDetail(root, tile) {
  if (!tile) return;
  const materials = new Set();
  root.traverse(node => {
    if (!node.isMesh) return;
    for (const material of [].concat(node.material)) {
      if (surfaces.has(material.name)) materials.add(material);
    }
  });
  for (const material of materials) {
    const kind = surfaces.get(material.name);
    const previous = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    const turf = kind === 'grass' ? '1.0' : kind === 'earth' ? '0.0' :
      'smoothstep(-0.045, 0.14, (diffuseColor.g - diffuseColor.r) / max(.012, diffuseColor.r + diffuseColor.g))';
    material.onBeforeCompile = function (shader, renderer) {
      previous.call(this, shader, renderer);
      shader.uniforms.highlandGrain = {value:tile};
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 highlandPoint;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nhighlandPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 highlandPoint;\nuniform sampler2D highlandGrain;')
        .replace('#include <map_fragment>', [
          'float highlandAmount = 1.0 - smoothstep(12.0, 40.0, distance(cameraPosition, highlandPoint));',
          'float highlandRelief = 0.0;',
          kind === 'grass' ? macroColour : '#include <map_fragment>',
          applyGrain.replace('TURF_WEIGHT', turf)
        ].join('\n'))
        .replace('#include <normal_fragment_maps>', groundNormal.replace('KEEP_MACRO_NORMAL', kind === 'grass' ? '0.88' : '0.20'));
    };
    material.customProgramCacheKey = () => key + '|highland-grain-2|' + kind;
    material.needsUpdate = true;
  }
}
