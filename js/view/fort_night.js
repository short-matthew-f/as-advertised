// Night: a dark blue sheet over the ground with a hole for every light. Dim, never black: at its deepest you still see the shape of everything.
import * as T from 'three';
const MAX = 18;
export class Night {
  constructor(scene) {
    this.L = Array.from({ length: MAX }, () => new T.Vector4(0, 0, .01, 0));
    this.m = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, uniforms: { L: { value: this.L }, t: { value: 0 } },
      vertexShader: 'varying vec2 w;void main(){vec4 p=modelMatrix*vec4(position,1.);w=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}',
      fragmentShader: `varying vec2 w;uniform vec4 L[${MAX}];uniform float t;void main(){float dark=1.,warm=0.;for(int i=0;i<${MAX};i++){vec4 l=L[i];float r=l.z*(1.+.025*sin(t*7.+l.x*3.)*l.w),d=length(w-l.xy);float k=1.-smoothstep(r*.72,r*1.02,d);dark*=1.-k;warm=max(warm,(1.-smoothstep(0.,r,d))*(.35+.65*l.w));}
        float a=.62*dark;gl_FragColor=vec4(vec3(.055,.085,.21)*a+vec3(.30,.17,.06)*warm*.42,a);}` });
    this.q = new T.Mesh(new T.PlaneGeometry(150, 150).rotateX(-Math.PI / 2), this.m); this.q.position.y = .7;
    this.q.renderOrder = 12; this.q.frustumCulled = false;
    scene.add(this.q);
  }
  update(lights, t) {
    this.m.uniforms.t.value = t;
    for (let i = 0; i < MAX; i++) {
      const g = lights[i]; if (g) this.L[i].set(g.x, -g.y, Math.max(.01, g.r), g.fire ? 1 : 0); else this.L[i].set(0, 0, .01, 0);
    }
  }
}
