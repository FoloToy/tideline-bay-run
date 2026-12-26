// Local, temporary GLB fitting for the academy turntable. No upload or persistence.
// GLTFLoader is from three 0.160.1, aliased to the same THREE as the host renderer.
(function (root) {
  "use strict";
  const T = root.THREE;
  function embedded(buffer) {
    const v = new DataView(buffer);
    if (v.getUint32(0,true) !== 0x46546c67 || v.getUint32(4,true) !== 2 ||
        v.getUint32(8,true) !== buffer.byteLength || v.getUint32(16,true) !== 0x4e4f534a) throw Error("GLB 2.0");
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,v.getUint32(12,true))));
    if (json.buffers?.length !== 1 || json.buffers[0].uri != null ||
        json.images?.some(i => i.uri != null || !Number.isInteger(i.bufferView) ||
          !["image/jpeg","image/png","image/webp"].includes(i.mimeType))) throw Error("Not embedded");
    if (json.extensionsUsed?.some(e => ["KHR_draco_mesh_compression","EXT_meshopt_compression","KHR_texture_basisu"].includes(e))) throw Error("Codec");
  }
  function release(group) {
    const resources = new Set();
    group.removeFromParent();
    group.traverse(node => {
      if (node.geometry) resources.add(node.geometry);
      if (node.skeleton) resources.add(node.skeleton);
      for (const m of [node.material].flat().filter(Boolean)) {
        resources.add(m);
        for (const map of Object.values(m)) if (map?.isTexture) resources.add(map);
      }
    });
    for (const item of resources) {
      item.dispose();
      if (item.isTexture) item.image?.close?.();
    }
  }
  async function read(file) {
    const bytes = await file.arrayBuffer();
    embedded(bytes);
    const manager = new T.LoadingManager();
    manager.setURLModifier(url => {
      if (!url.startsWith("blob:")) throw Error("External resource");
      return url;
    });
    const {scene,animations} = await new root.AcademyGLTF.GLTFLoader(manager).parseAsync(bytes,"");
    const model = new T.Group();
    model.add(scene);
    try {
      let triangles=0, rigged=false;
      scene.traverse(node => {
        if (node.isLight || node.isCamera) node.visible=false;
        if (!node.isMesh) return;
        const g=node.geometry;
        triangles+=Math.ceil((g.index || g.getAttribute("position")).count/3);
        rigged ||= !!node.isSkinnedMesh;
      });
      const box = new T.Box3().setFromObject(scene,true);
      const height = box.max.y-box.min.y;
      if (!triangles || !Number.isFinite(height) || height <= 0) throw Error("Empty mesh");
      const center=box.getCenter(new T.Vector3());
      scene.position.sub(center.setY(box.min.y));
      const idle=animations.find(clip=>/idle|breath|stand/i.test(clip.name));
      const mixer=idle && new T.AnimationMixer(scene);
      if (idle) mixer.clipAction(idle).play();
      return {model,height,triangles,rigged,mixer};
    } catch (e) { release(model); throw e; }
  }
  root.mountFitting = function ({$,T:label,getWorld}) {
    const button=$("fit-model"), input=$("fit-file"), status=$("fit-info");
    const initial=button.textContent;
    const tell = text => { status.textContent=text; status.hidden=!text; };
    function remove() {
      const world=getWorld(), fit=world?.fitting;
      if (fit) {
        fit.mixer?.stopAllAction();
        release(fit.model);
        world.fitting=null;
        world.wiz1.group.visible=true;
      }
      button.textContent=initial;
      button.setAttribute("aria-pressed","false");
      tell("");
    }
    button.onclick=()=> {
      if (getWorld()?.fitting) remove();
      else input.click();
    };
    input.onchange=async()=>{
      const file=input.files?.[0];
      input.value="";
      if (!file) return;
      if (file.size>64*1024*1024) return tell(label("请导出小于 64 MB 的轻量 GLB","Export a smaller GLB under 64 MB"));
      button.disabled=true;
      tell(label("正在读取本地模型…","Loading local model…"));
      try {
        const world=getWorld();
        if (!world) throw Error("WebGL");
        const fit=await read(file);
        if (world.cameraMode !== "gallery") {release(fit.model); tell(""); return;}
        world.fitting=fit;
        world.duelGroup.add(fit.model);
        button.setAttribute("aria-pressed","true");
        button.textContent=label("退出试装","End preview");
        tell([label("仅预览","Preview only"),fit.triangles.toLocaleString()+label(" 面"," tris"),
          fit.rigged ? label("有骨骼","Rigged") : label("无骨骼","Unrigged")].join(" · "));
      } catch (_) {
        tell(label("请选择 GLB 2.0，内嵌贴图，关闭几何压缩","Choose GLB 2.0 with embedded textures and no compression"));
      } finally { button.disabled=false; }
    };
    return remove;
  };
})(window);
