import * as T from '../face-racing/vendor/three.module.min.js';

const vertexShader=`
  varying vec2 uv0;
  void main(){
    uv0 = position.xy * .5 + .5;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

// Gather the hot samples before averaging. A narrow, highly saturated spell
// can have low luminance even when one colour channel is fully lit.
const bright=`
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 uv0;
  vec3 extractLight(vec2 uv) {
    vec3 c = texture2D(source, uv).rgb;
    float peak = max(c.r, max(c.g,c.b));
    float chroma = peak - min(c.r, min(c.g,c.b));
    float weight = smoothstep(.49, .99, peak + chroma * .28);
    return c * weight;
  }
  void main(){
    vec2 d = texel * .5;
    vec3 light = extractLight(uv0 + d) + extractLight(uv0 - d)
               + extractLight(uv0 + vec2(d.x,-d.y)) + extractLight(uv0 + vec2(-d.x,d.y));
    gl_FragColor = vec4(light * .25, 1.);
  }`;

const blur=`
  uniform sampler2D source;
  uniform vec2 texel;
  varying vec2 uv0;
  void main(){
    vec2 d = texel * 1.5;
    vec3 light = texture2D(source,uv0).rgb * 4.;
    light += texture2D(source,uv0+d).rgb + texture2D(source,uv0-d).rgb;
    light += texture2D(source,uv0+vec2(d.x,-d.y)).rgb + texture2D(source,uv0+vec2(-d.x,d.y)).rgb;
    gl_FragColor = vec4(light * .125, 1.);
  }`;

const composite=`
  uniform sampler2D original, nearGlow, midGlow, farGlow;
  varying vec2 uv0;
  void main(){
    vec4 raw = texture2D(original,uv0);
    vec3 c = raw.rgb;
    vec3 halo = texture2D(nearGlow,uv0).rgb * .17
              + texture2D(midGlow,uv0).rgb * .13
              + texture2D(farGlow,uv0).rgb * .11;
    float luma = dot(c,vec3(.2126,.7152,.0722));
    float shadow = 1. - smoothstep(.01,.22,luma);
    c *= mix(vec3(1.055,1.034,1.01),vec3(.876,.923,.984),shadow);
    c = mix(vec3(luma),c,1.036);
    c += halo * max(vec3(0.), 1. - c) * raw.a;
    vec2 p = uv0 * 2. - 1.;
    c *= 1. - .145 * smoothstep(.35,2.,dot(p,p));
    gl_FragColor = vec4(max(c,vec3(0.)),raw.a);
    #include <colorspace_fragment>
  }`;

export function makeGrade(renderer){
  // sRGB8 has extra precision in shadows and hardware sRGB decoding on read.
  // Only the scene needs a depth buffer and edge antialiasing.
  const sceneTarget=new T.WebGLRenderTarget(1,1,{
    colorSpace:T.SRGBColorSpace,
    samples:renderer.getContext().getContextAttributes()?.antialias ? 2 : 0
  });
  const levels=Array.from({length:4},()=>new T.WebGLRenderTarget(1,1,{depthBuffer:false}));
  const size=new T.Vector2();
  const uniforms={
    original:{value:sceneTarget.texture},
    nearGlow:{value:levels[1].texture},
    midGlow:{value:levels[2].texture},
    farGlow:{value:levels[3].texture},
    texel:{value:new T.Vector2()},
    source:{value:null}
  };
  function material(fragmentShader){
    return new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
      depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false});
  }
  const extract=material(bright),downsample=material(blur),finish=material(composite);
  const lens=new T.Camera();
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3));
  const triangle=new T.Mesh(geometry,extract);
  triangle.frustumCulled=false;

  function render(scene,camera){
    renderer.getDrawingBufferSize(size);
    if(!size.x || !size.y)return;
    const target=renderer.getRenderTarget();
    sceneTarget.setSize(size.x,size.y);
    renderer.setRenderTarget(sceneTarget);
    renderer.render(scene,camera);
    let source=sceneTarget;
    for(const level of levels){
      level.setSize(Math.ceil(source.width/2),Math.ceil(source.height/2));
      triangle.material=source===sceneTarget ? extract : downsample;
      uniforms.source.value=source.texture;
      uniforms.texel.value.set(1/source.width,1/source.height);
      renderer.setRenderTarget(level);
      renderer.render(triangle,lens);
      source=level;
    }
    renderer.setRenderTarget(target);
    triangle.material=finish;
    renderer.render(triangle,lens);
  }

  function dispose(){
    for(const resource of [sceneTarget,...levels,extract,downsample,finish,geometry])resource.dispose();
  }
  return {render,dispose};
}
