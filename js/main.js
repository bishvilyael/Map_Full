loadMapTitle();
// The converter publishes the actual layer pairs; no hard-coded maximum badge.
async function map17StartFullMap() {
  try {
    const response = await fetch('layers.json', {cache: 'no-store'});
    if (!response.ok) throw new Error(`layers.json HTTP ${response.status}`);
    const manifest = await response.json();
    const labels = manifest.layers;
    if (!Array.isArray(labels) || !labels.length ||
        labels.some(label => typeof label !== 'string' || !/^(?:0|\d+-\d+)$/.test(label)) ||
        new Set(labels).size !== labels.length) throw new Error('Invalid layers.json');
    labels.sort((a, b) => Number(a.split('-')[0]) - Number(b.split('-')[0]));
    const previous = new Map(GEOJSON_FILES.map(item => [item.label, item.visible]));
    GEOJSON_FILES.splice(0, GEOJSON_FILES.length, ...labels.map(label => ({
      label, israelFile: `json/${label}_israel.geojson`, restFile: `json/${label}_rest.geojson`,
      visible: previous.has(label) ? previous.get(label) : true
    })));
    await initMap();
  } catch (err) {
    console.error(err);
    setStatus('שגיאה בטעינת רשימת השכבות: ' + err.message);
    alert('שגיאה בטעינת רשימת השכבות: ' + err.message);
  }
}
map17StartFullMap();
