import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, query, orderBy, addDoc, updateDoc, deleteDoc, doc, serverTimestamp } from 'firebase/firestore';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { Drone, Plus } from 'lucide-react';
import { db } from '../../firebase';
import { deleteCloudinaryImage, uploadModel, deleteModel, logAdminAction } from '../../lib/adminApi';
import { cloudinaryWidth } from '../../lib/cloudinary';
import EditorPanel from './ui/EditorPanel';
import Field from './ui/Field';
import FileField from './ui/FileField';
import Row from './ui/Row';
import Switch from './ui/Switch';
import TabHead from './ui/TabHead';
import { confirmAction, notify, notifyError } from './ui/notify';
import useUpload from './ui/useUpload';

const EMPTY_DRONE_FORM = {
  name: '',
  description: '',
  longDescription: '',
  image: '',
  modelUrl: '',
  modelPath: '',
  modelName: '',
  order: 0,
  isActive: true,
  components: [],
};

const DronesTab = ({ user }) => {
  const [drones, setDrones] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null); // an id, 'new', or null
  const [uploadingImage, uploadImage] = useUpload();
  const [uploadingModel, uploadDroneModel] = useUpload();
  const [formData, setFormData] = useState(EMPTY_DRONE_FORM);
  // Part names read from the model, tagged with the URL they came from, so
  // "loading" and "no model" are derived instead of set inside the effect.
  const [modelParts, setModelParts] = useState({ url: null, names: [] });
  const nodeNames = formData.modelUrl && modelParts.url === formData.modelUrl ? modelParts.names : [];
  const loadingNodes = Boolean(formData.modelUrl) && modelParts.url !== formData.modelUrl;

  useEffect(() => {
    const qDrones = query(collection(db, 'drones'), orderBy('order', 'asc'));
    const unsub = onSnapshot(qDrones, (snapshot) => {
      setDrones(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.error('Error fetching drones:', error);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  // Whenever a model is present, load it in the browser and read out its
  // top-level node names — fully automatic, no AI/manual step. These become the
  // checklist of parts the admin can mark as interactive.
  useEffect(() => {
    const url = formData.modelUrl;
    if (!url) return undefined;
    let cancelled = false;
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    // Self-hosted Draco decoder (public/draco/) — no third-party CDN at runtime.
    draco.setDecoderPath('/draco/');
    loader.setDRACOLoader(draco);
    loader.load(
      url,
      (gltf) => {
        if (cancelled) return;
        const names = gltf.scene.children.map((n) => n.name).filter(Boolean);
        setModelParts({ url, names });
        draco.dispose();
      },
      undefined,
      (err) => {
        if (cancelled) return;
        console.error('Failed to read model parts:', err);
        setModelParts({ url, names: [] });
        draco.dispose();
      },
    );
    return () => { cancelled = true; };
  }, [formData.modelUrl]);

  // ── Interactive-component helpers ──
  const getComponent = (nodeName) => formData.components.find((c) => c.nodeName === nodeName);

  const toggleComponent = (nodeName) => {
    setFormData((prev) => {
      const exists = prev.components.some((c) => c.nodeName === nodeName);
      return {
        ...prev,
        components: exists
          ? prev.components.filter((c) => c.nodeName !== nodeName)
          : [...prev.components, { nodeName, label: nodeName, description: '' }],
      };
    });
  };

  const updateComponent = (nodeName, field, value) => {
    setFormData((prev) => ({
      ...prev,
      components: prev.components.map((c) => (c.nodeName === nodeName ? { ...c, [field]: value } : c)),
    }));
  };

  const change = (name) => (value) => setFormData((prev) => ({ ...prev, [name]: value }));

  const folder = () => `drones/${formData.name.trim().replace(/\s+/g, '-')}`;

  const handleImageUpload = async ([file]) => {
    const data = await uploadImage(file, folder());
    if (data) change('image')(data.secure_url);
  };

  const handleModelUpload = async ([file]) => {
    if (!/\.(glb|gltf)$/i.test(file.name)) {
      notifyError('That is not a 3D model the site can show. Choose a .glb file.');
      return;
    }
    const data = await uploadDroneModel(file, folder(), uploadModel);
    if (data) setFormData((prev) => ({ ...prev, modelUrl: data.url, modelPath: data.path, modelName: file.name }));
  };

  const handleAdd = () => {
    setFormData({ ...EMPTY_DRONE_FORM, order: Math.max(-1, ...drones.map((d) => Number(d.order) || 0)) + 1 });
    setEditingId('new');
  };

  const handleEdit = (item) => {
    setFormData({
      name: item.name || '',
      description: item.description || '',
      longDescription: item.longDescription || '',
      image: item.image || '',
      modelUrl: item.modelUrl || '',
      modelPath: item.modelPath || '',
      modelName: item.modelName || '',
      order: item.order || 0,
      isActive: item.isActive !== false,
      components: item.components || [],
    });
    setEditingId(item.id);
  };

  const handleDelete = async (item) => {
    if (!await confirmAction({ title: `Delete ${item.name}?`, text: 'It disappears from the website, with its photo and 3D model. To hide it for a while, edit it and switch it off instead.', action: 'Delete' })) return;
    try {
      await deleteDoc(doc(db, 'drones', item.id));
      await deleteCloudinaryImage(item.image);
      await deleteModel(item.modelPath);
      await logAdminAction('DELETE', 'Drone', `Deleted drone: ${item.name}`);
      notify(`${item.name} deleted.`);
    } catch (error) {
      console.error('Delete error:', error);
      notifyError('This was not deleted. You might not have permission.');
    }
  };

  const handleSave = async () => {
    if (!formData.image || !formData.modelUrl) {
      notifyError(`Add ${!formData.image ? 'a photo' : 'a 3D model'} first. A drone needs both.`);
      return false;
    }
    const dataToSave = {
      name: formData.name,
      description: formData.description,
      longDescription: formData.longDescription,
      image: formData.image,
      modelUrl: formData.modelUrl,
      modelPath: formData.modelPath,
      modelName: formData.modelName,
      order: Number(formData.order),
      isActive: formData.isActive,
      components: formData.components,
      updatedAt: serverTimestamp(),
      updatedBy: user.email,
    };

    try {
      if (editingId === 'new') {
        dataToSave.createdAt = serverTimestamp();
        dataToSave.createdBy = user.email;
        await addDoc(collection(db, 'drones'), dataToSave);
        await logAdminAction('CREATE', 'Drone', `Created drone: ${dataToSave.name}`);
      } else {
        const old = drones.find((d) => d.id === editingId);
        await updateDoc(doc(db, 'drones', editingId), dataToSave);
        // Clean up replaced assets, now that nothing shows them.
        if (old?.image && old.image !== formData.image) await deleteCloudinaryImage(old.image);
        if (old?.modelPath && old.modelPath !== formData.modelPath) await deleteModel(old.modelPath);
        await logAdminAction('UPDATE', 'Drone', `Updated drone: ${dataToSave.name}`);
      }
      notify(`${dataToSave.name} saved.`);
      return true;
    } catch (error) {
      console.error('Save error:', error);
      notifyError('This was not saved. You might not have permission.');
      return false;
    }
  };

  const nameFirst = !formData.name.trim() && 'Fill in the name first';
  // Saved for an earlier upload of the model, but the part no longer exists. The
  // viewer ignores them; let the admin clear them.
  const missingParts = nodeNames.length > 0 ? formData.components.filter((c) => !nodeNames.includes(c.nodeName)) : [];

  return (
    <>
      <TabHead title="Drones" text="The drones visitors can turn around in 3D, in the order they appear." page="/drones">
        <button type="button" className="admin-btn is-main" onClick={handleAdd}><Plus size={18} aria-hidden="true" />Add drone</button>
      </TabHead>

      {loading ? <p className="admin-loading">Loading…</p> : drones.length === 0 ? (
        <p className="admin-empty">No drones yet. Add the first one.</p>
      ) : (
        <ul className="admin-list">
          {drones.map((item) => (
            <Row
              key={item.id}
              picture={item.image ? cloudinaryWidth(item.image, 300) : <Drone size={20} aria-hidden="true" />}
              title={item.name}
              tag={!item.isActive && 'Hidden'}
              detail={!item.modelUrl ? 'No 3D model' : item.components?.length ? `${item.components.length} part${item.components.length > 1 ? 's' : ''} to click on` : 'No parts to click on yet'}
              isHidden={!item.isActive}
              onOpen={() => handleEdit(item)}
              onDelete={() => handleDelete(item)}
            />
          ))}
        </ul>
      )}

      {editingId && (
        <EditorPanel title={editingId === 'new' ? 'Add drone' : 'Edit drone'} value={formData} onSave={handleSave} onClose={() => setEditingId(null)} busy={uploadingImage || uploadingModel}>
          <Field label="Name" value={formData.name} onChange={change('name')} required placeholder="Swaayatt" />
          <Field label="Short description" as="textarea" rows={2} value={formData.description} onChange={change('description')} hint="Used when there is no full description." />
          <Field label="Full description" as="textarea" rows={5} value={formData.longDescription} onChange={change('longDescription')} hint="Shown beside the 3D model. Leave an empty line between paragraphs." />
          <FileField label="Photo" value={formData.image} onFiles={handleImageUpload} onLink={change('image')} uploading={uploadingImage} blocked={nameFirst} />
          <FileField
            label="3D model"
            kind="model"
            hint="One .glb file, up to 50 MB. The site makes it smaller by itself, which can take a minute."
            value={formData.modelUrl}
            fileName={formData.modelName}
            onFiles={handleModelUpload}
            uploading={uploadingModel}
            blocked={nameFirst}
          />

          <details className="admin-details">
            <summary>How to get a .glb file</summary>
            <h3>Export it from FreeCAD</h3>
            <ul>
              <li>Name each part in the model tree, such as “Front Left Motor”. Those names are what visitors can click.</li>
              <li>Select all parts, then choose File, Export, and the type glTF Binary (.glb).</li>
              <li>A plain .gltf keeps its shapes in a separate .bin file, so the site cannot make it smaller. Use .glb.</li>
            </ul>
            <h3>If a very large file will not upload</h3>
            <ol>
              <li><a href="/glb-optimizer.zip" download>Download the optimizer</a> and unzip it.</li>
              <li>Install <a href="https://nodejs.org" target="_blank" rel="noreferrer">Node.js</a>, open a terminal in that folder and run <code>npm install</code>.</li>
              <li>Put your file in <code>input</code> and run <code>npm run optimize</code>.</li>
              <li>Upload the file from <code>output</code> here.</li>
            </ol>
          </details>

          {formData.modelUrl && (
            <fieldset className="admin-field">
              <legend>Parts to click on</legend>
              <p className="admin-hint">Tick the parts visitors can click in the 3D view, then name and describe them.</p>
              {loadingNodes && <p className="admin-hint">Reading the model…</p>}
              {!loadingNodes && nodeNames.length === 0 && <p className="admin-hint">This model has no named parts.</p>}
              <ul className="admin-model-parts">
                {nodeNames.map((nodeName) => {
                  const chosen = getComponent(nodeName);
                  return (
                    <li key={nodeName}>
                      <label><input type="checkbox" checked={!!chosen} onChange={() => toggleComponent(nodeName)} />{nodeName}</label>
                      {chosen && (
                        <>
                          <Field label="Name visitors see" value={chosen.label} onChange={(value) => updateComponent(nodeName, 'label', value)} placeholder="Flight Controller" />
                          <Field label="Description" as="textarea" rows={2} value={chosen.description} onChange={(value) => updateComponent(nodeName, 'description', value)} />
                        </>
                      )}
                    </li>
                  );
                })}
                {missingParts.map((c) => (
                  <li key={c.nodeName} className="is-missing">
                    <span>{c.label || c.nodeName}<small>Not in this model any more</small></span>
                    <button type="button" className="admin-btn is-small" onClick={() => toggleComponent(c.nodeName)}>Remove</button>
                  </li>
                ))}
              </ul>
            </fieldset>
          )}

          <Field label="Position in the list" type="number" value={formData.order} onChange={change('order')} required hint="Lower numbers come first." />
          <Switch label="Show on the website" checked={formData.isActive} onChange={change('isActive')} />
        </EditorPanel>
      )}
    </>
  );
};

export default DronesTab;
