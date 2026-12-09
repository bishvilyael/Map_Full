function buildLayerList() {
  layersListEl.innerHTML = '';

  Object.values(layerRegistry).forEach(layerInfo => {
    const block = document.createElement('div');
    block.className = 'layer-block';

    block.innerHTML = `
      <div class="layer-row">
        <div class="layer-title" data-role="layer-title"></div>
        <div class="layer-tools">
          <button data-action="toggle-layer">${map.hasLayer(layerInfo.layer) ? 'הסתר' : 'הצג'}</button>
        </div>
      </div>
      <div class="layer-items"></div>`;

    const itemsDiv = block.querySelector('.layer-items');

    const titleDiv = block.querySelector('[data-role="layer-title"]');
    let layerItemsToggleBtn = null;

    if (typeof buildLayerHeaderTitleElement === 'function') {
      const titleParts = buildLayerHeaderTitleElement(layerInfo.label, layerInfo.items.length);
      titleDiv.appendChild(titleParts.wrap);
      layerItemsToggleBtn = titleParts.button;
      layerItemsToggleBtn.dataset.layerListToggle = '1';
    } else {
      titleDiv.textContent = `${layerInfo.label} (${layerInfo.items.length})`;
    }

    function buildLayerItemsOnDemand() {
      if (itemsDiv.dataset.built === '1') return;

      const fragment = document.createDocumentFragment();

      if (typeof buildLayerItemsStickyHeader === 'function') {
        fragment.appendChild(buildLayerItemsStickyHeader());
      }

      const openItem = (item) => {
        showItemMarker(item, DEFAULT_ZOOM_ON_SEARCH);
      };

      const createItemRow = (item, options) => {
        let row;
        if (typeof buildLayerItemRowElement === 'function') {
          row = buildLayerItemRowElement(item, options || {});
        } else {
          row = document.createElement('div');
          row.className = 'layer-item';
          row.textContent = item.name || '';
        }

        row.addEventListener('click', () => openItem(item));
        return row;
      };

      if (typeof getLayerItemFields === 'function' && typeof buildLayerGroupSummaryRowElement === 'function') {
        const groups = new Map();

        layerInfo.items.forEach(item => {
          const fields = getLayerItemFields(item);
          const number = String(fields.number || item.name || '').replace(/^#\s*/, '').trim();
          const key = number || `__empty_${groups.size}`;

          if (!groups.has(key)) {
            groups.set(key, {
              number,
              displayName: fields.displayName || '',
              items: []
            });
          }

          const group = groups.get(key);
          if (!group.displayName && fields.displayName) group.displayName = fields.displayName;
          group.items.push(item);
        });

        groups.forEach(group => {
          if (group.items.length === 1) {
            fragment.appendChild(createItemRow(group.items[0]));
            return;
          }

          const detailsDiv = document.createElement('div');
          detailsDiv.className = 'layer-group-details';

          group.items.forEach(item => {
            detailsDiv.appendChild(createItemRow(item, { detail: true }));
          });

          const summaryRow = buildLayerGroupSummaryRowElement(group, () => {
            detailsDiv.classList.toggle('open');
            return detailsDiv.classList.contains('open');
          });

          fragment.appendChild(summaryRow);
          fragment.appendChild(detailsDiv);
        });
      } else {
        layerInfo.items.forEach(item => {
          fragment.appendChild(createItemRow(item));
        });
      }

      itemsDiv.appendChild(fragment);
      itemsDiv.dataset.built = '1';
    }

    block.querySelector('[data-action="toggle-layer"]').addEventListener('click', (e) => {
      if (map.hasLayer(layerInfo.layer)) {
        map.removeLayer(layerInfo.layer);
        e.target.textContent = 'הצג';
      } else {
        map.addLayer(layerInfo.layer);
        e.target.textContent = 'הסתר';
      }
    });

    if (layerItemsToggleBtn) {
      layerItemsToggleBtn.addEventListener('click', () => {
        buildLayerItemsOnDemand();
        itemsDiv.classList.toggle('open');
        if (typeof syncLayerItemsTriangleButton === 'function') {
          syncLayerItemsTriangleButton(layerItemsToggleBtn, itemsDiv);
        }
      });

      if (typeof initLayerItemsTriangleButton === 'function') {
        initLayerItemsTriangleButton(layerItemsToggleBtn, itemsDiv);
      }
    }

    layersListEl.appendChild(block);
  });

  if (typeof initLayersPanelMasterToggle === 'function') {
    initLayersPanelMasterToggle('layers');
  }
}

function waitForBrowser(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function createMapClusterIcon(cluster) {
  const count = cluster.getChildCount();
  return L.divIcon({
    className: 'map-cluster-div-icon',
    html: `<div class="map-cluster-icon"><img src="icons/header-right.png" alt=""><span>${count}</span></div>`,
    iconSize: [66, 66],
    iconAnchor: [33, 33]
  });
}

function updateMarkerModeButton() {
  const btn = document.getElementById('markerModeBtn');
  if (!btn) return;
  const clustered = markerDisplayMode === 'cluster';
  btn.textContent = clustered ? 'תצוגה רגילה' : 'תצוגת אשכולות';
  btn.title = clustered ? 'מעבר לתצוגה הקודמת: כל נקודה בנפרד' : 'מעבר לתצוגת אשכולות';
  btn.classList.toggle('classic-active', !clustered);
}

function setMarkerDisplayMode(mode) {
  const nextMode = mode === 'classic' ? 'classic' : 'cluster';
  if (nextMode === markerDisplayMode) {
    updateMarkerModeButton();
    return;
  }

  map.closePopup();
  markerDisplayMode = nextMode;

  Object.values(layerRegistry).forEach(layerInfo => {
    if (!layerInfo || !layerInfo.layer) return;
    if (nextMode === 'cluster') {
      if (layerInfo.layer.hasLayer(layerInfo.plainLayer)) layerInfo.layer.removeLayer(layerInfo.plainLayer);
      if (!layerInfo.layer.hasLayer(layerInfo.clusterLayer)) layerInfo.layer.addLayer(layerInfo.clusterLayer);
    } else {
      if (layerInfo.layer.hasLayer(layerInfo.clusterLayer)) layerInfo.layer.removeLayer(layerInfo.clusterLayer);
      if (!layerInfo.layer.hasLayer(layerInfo.plainLayer)) layerInfo.layer.addLayer(layerInfo.plainLayer);
    }
  });

  updateMarkerModeButton();
}

function toggleMarkerDisplayMode() {
  setMarkerDisplayMode(markerDisplayMode === 'cluster' ? 'classic' : 'cluster');
}

function getOrCreateLayerInfo(layerLabel, visible) {
  if (layerRegistry[layerLabel]) {
    return layerRegistry[layerLabel];
  }

  const clusterLayer = L.markerClusterGroup({
    showCoverageOnHover: false,
    spiderfyOnMaxZoom: true,
    removeOutsideVisibleBounds: true,
    animate: false,
    maxClusterRadius: 60,
    iconCreateFunction: createMapClusterIcon
  });
  const plainLayer = L.layerGroup();
  const layer = L.layerGroup();
  layer.addLayer(clusterLayer);

  const layerInfo = {
    layer,
    clusterLayer,
    plainLayer,
    count: 0,
    label: layerLabel,
    items: [],
    israelCount: 0,
    restCount: 0,
    israelLoaded: false,
    restLoaded: false
  };

  overlays[layerLabel] = layerInfo.layer;
  layerRegistry[layerLabel] = layerInfo;

  if (visible) {
    layerInfo.layer.addTo(map);
  }

  return layerInfo;
}

async function fetchGeoJson(filePath) {
  const response = await fetch(filePath);
  if (!response.ok) throw new Error(`Failed to load ${filePath} (HTTP ${response.status})`);

  const data = await response.json();
  if (!data || !Array.isArray(data.features)) throw new Error(`Invalid GeoJSON in ${filePath}`);

  return data;
}

function addFeatureToLayer(feature, layerInfo) {
  const latlng = getFeatureLatLng(feature);
  if (!latlng) return false;

  const props = feature.properties || {};
  const name = getFeatureName(props);
  const rawDescriptionHtml = getFeatureDescription(props);

  const marker = L.marker(latlng, { icon: createMarkerIcon(name) });
    // Map17: temporary overlapping-marker drag V4
    let map17Selection = null;

    function map17MarkerRects(m) {
      const el = m.getElement();
      if (!el || !map.hasLayer(m)) return [];
      const parts = [...el.querySelectorAll('img, .custom-marker-label')];
      return (parts.length ? parts : [el]).map(part => part.getBoundingClientRect())
        .filter(r => r.width > 0 && r.height > 0);
    }

    function map17OverlapCount(activeMarker = marker) {
      const own = map17MarkerRects(activeMarker);
      if (!own.length) return 0;
      return searchableItems.reduce((count, item) => {
        const other = item.marker;
        if (!other || other === marker) return count;
        const overlap = map17MarkerRects(other).some(b => own.some(a =>
          a.left < b.right && a.right > b.left &&
          a.top < b.bottom && a.bottom > b.top));
        return count + (overlap ? 1 : 0);
      }, 0);
    }

    function map17RefreshNotice(s) {
      if (map17Selection !== s || !s.proxy || !s.notice) return;
      const count = map17OverlapCount(s.proxy);
      if (!count) {
        s.notice.style.display = 'none';
        if (s.blink) { s.blink.cancel(); s.blink = null; }
        return;
      }
      s.notice.textContent = count === 1
        ? 'קיימת נקודה נוספת מתחתי — ניתן לגרור אותי.'
        : `קיימות ${count} נקודות נוספות מתחתי או בסמוך אליי — ניתן לגרור אותי.`;
      s.notice.style.display = '';
      if (!s.blink) {
        s.blink = s.notice.animate([
          { opacity: 1, offset: 0, easing: 'steps(1,end)' },
          { opacity: 0, offset: 0.5, easing: 'steps(1,end)' },
          { opacity: 1, offset: 1 }
        ], { duration: 1000, iterations: Infinity });
      }
    }

    function map17ScheduleNotice(s) {
      if (s.noticeFrame != null) return;
      s.noticeFrame = requestAnimationFrame(() => {
        s.noticeFrame = null;
        map17RefreshNotice(s);
      });
    }

    function map17RemoveProxy(s, resetPopup) {
      if (s.noticeFrame != null) {
        cancelAnimationFrame(s.noticeFrame);
        s.noticeFrame = null;
      }
      if (s.blink) { s.blink.cancel(); s.blink = null; }
      if (s.moveEnd) { map.off('moveend', s.moveEnd); s.moveEnd = null; }
      if (s.proxy) {
        s.proxy.off('dragend', s.dragEnd);
        s.proxy.off('drag', s.dragMove);
        if (s.proxy.dragging) s.proxy.dragging.disable();
        map.removeLayer(s.proxy);
        s.proxy = null;
      }
      if (s.hiddenIcon) {
        s.hiddenIcon.style.visibility = s.oldVisibility;
        s.hiddenIcon = null;
      }
      if (s.notice) { s.notice.remove(); s.notice = null; }
      if (resetPopup && marker.isPopupOpen()) {
        s.popup.setLatLng(marker.getLatLng());
      }
    }

    function map17EnableOverlap(s) {
      if (map17Selection !== s || s.proxy || !marker.isPopupOpen() || !map.hasLayer(marker)) return;
      const count = map17OverlapCount();
      if (!count) return;
      const content = s.popup.getElement()?.querySelector('.leaflet-popup-content');
      const originalIcon = marker.getElement();
      if (!content || !originalIcon) return;
      // A separate, transient marker avoids moving a member of MarkerCluster.
      // The source marker, searchableItems and GeoJSON coordinates never change.
      try {
        s.proxy = L.marker(marker.getLatLng(), {
          icon: marker.options.icon,
          draggable: true,
          zIndexOffset: s.originalZ + 100001,
          bubblingMouseEvents: false,
          keyboard: false,
          title: 'גרירה'
        }).addTo(map);
        const proxyIcon = s.proxy.getElement();
        if (!proxyIcon) throw new Error('Temporary marker icon unavailable');
        const label = proxyIcon.querySelector('.custom-marker-label');
        if (label) {
          label.style.backgroundColor = '#fff';
          label.style.boxShadow = '0 0 0 3px #fff';
        }
        s.hiddenIcon = originalIcon;
        s.oldVisibility = originalIcon.style.visibility;
        originalIcon.style.visibility = 'hidden';
        s.dragEnd = () => {
          if (map17Selection === s && s.proxy && marker.isPopupOpen()) {
            s.popup.setLatLng(s.proxy.getLatLng());
            map17ScheduleNotice(s);
          }
        };
        s.proxy.on('dragend', s.dragEnd);
        s.dragMove = () => map17ScheduleNotice(s);
        s.proxy.on('drag', s.dragMove);
        s.moveEnd = () => map17ScheduleNotice(s);
        map.on('moveend', s.moveEnd);
        s.notice = document.createElement('div');
        s.notice.dir = 'rtl';
        s.notice.style.cssText = [
          'position:absolute', 'bottom:calc(100% + 5px)', 'left:50%',
          'transform:translateX(-50%)', 'width:max-content',
          'max-width:min(290px,calc(100vw - 24px))', 'box-sizing:border-box',
          'padding:4px 6px', 'margin:0', 'border:1px solid #d99a20',
          'border-radius:5px', 'background:#fff3cd', 'color:#664d03',
          'font:500 13px/1.35 Arial,sans-serif', 'text-align:center',
          'white-space:normal', 'pointer-events:none'
        ].join(';');
        // A separate visual box outside the popup content wrapper.
        s.popup.getElement().appendChild(s.notice);
        map17RefreshNotice(s);
      } catch (err) {
        map17RemoveProxy(s, false);
        console.error('Map17 temporary marker:', err);
      }
    }

    marker.on('popupopen', function (e) {
      if (map17Selection) return;
      const s = {popup: e.popup, originalZ: marker.options.zIndexOffset || 0};
      map17Selection = s;
      marker.setZIndexOffset(s.originalZ + 100000);
      s.zoomStart = () => map17RemoveProxy(s, true);
      s.zoomEnd = () => requestAnimationFrame(() => map17EnableOverlap(s));
      map.on('zoomstart', s.zoomStart);
      map.on('zoomend', s.zoomEnd);
      map17EnableOverlap(s);
    });
    marker.on('popupclose', function () {
      const s = map17Selection;
      if (!s) return;
      map17Selection = null;
      map.off('zoomstart', s.zoomStart);
      map.off('zoomend', s.zoomEnd);
      map17RemoveProxy(s, false);
      // Reset the popup anchor too, for a later reopening.
      s.popup.setLatLng(marker.getLatLng());
      marker.setZIndexOffset(s.originalZ);
    });

  // פופאפ עצל: ה-HTML הכבד נבנה רק בפעם הראשונה שהפופאפ באמת נפתח.
  marker.bindPopup(function () {
    if (!marker._cachedPopupHtml) {
      const descriptionHtml = normalizeDescriptionHtml(rawDescriptionHtml);
      marker._cachedPopupHtml = buildStandardPopupHtml(name, descriptionHtml);
    }
    return marker._cachedPopupHtml;
  }, {
    maxWidth: 340,
    minWidth: 220
  });

  layerInfo.clusterLayer.addLayer(marker);
  layerInfo.plainLayer.addLayer(marker);
  allBounds.push([latlng.lat, latlng.lng]);

  const descriptionText = stripHtml(rawDescriptionHtml);
  const searchText = `${name} ${descriptionText} ${layerInfo.label}`;
  const itemObj = {
    name,
    layerLabel: layerInfo.label,
    lat: latlng.lat,
    lon: latlng.lng,
    marker,
    props,
    rawDescriptionHtml,
    descriptionText,
    searchText,
    searchTextLower: searchText.toLowerCase()
  };

  searchableItems.push(itemObj);
  layerInfo.items.push(itemObj);

  layerInfo.count++;
  totalMarkers++;

  return true;
}

async function loadGeoJsonPart(filePath, layerLabel, visible, partName) {
  const layerInfo = getOrCreateLayerInfo(layerLabel, visible);
  const data = await fetchGeoJson(filePath);

  let addedCount = 0;
  data.features.forEach((feature) => {
    if (addFeatureToLayer(feature, layerInfo)) {
      addedCount++;
    }
  });

  if (partName === 'israel') {
    layerInfo.israelCount += addedCount;
    layerInfo.israelLoaded = true;
  } else if (partName === 'rest') {
    layerInfo.restCount += addedCount;
    layerInfo.restLoaded = true;
  }

  return { layerInfo, addedCount };
}

function markLayerListDirty() {
  isLayerListDirty = true;
}

function buildLayerListIfNeeded(force = false) {
  if (!force && isLayerListBuilt && !isLayerListDirty) return;
  buildLayerList();
  isLayerListBuilt = true;
  isLayerListDirty = false;
}

function updateLayerListCountsOnly() {
  markLayerListDirty();

  // לא בונים את רשימת היעלים בזמן טעינת המפה.
  // אם החלונית כבר פתוחה, מעדכנים רק את מבנה השכבות; שורות היעלים עצמן ייבנו בעת פתיחת השכבה.
  if (layersPanel.classList.contains('open')) {
    buildLayerListIfNeeded(true);
  }
}

function buildStatusText(isBackgroundDone, statusLines) {
  const title = isBackgroundDone
    ? 'טעינת כל הנקודות הושלמה'
    : 'הנקודות נטענות ברקע...';

  return `${title}
נטענו ${loadedLayers} שכבות
סה"כ ${totalMarkers} נקודות

${statusLines.join('\n')}`;
}

async function loadIsraelFirst() {
  const results = await Promise.allSettled(
    GEOJSON_FILES.map(item => loadGeoJsonPart(item.israelFile, item.label, item.visible, 'israel'))
  );

  loadedLayers = 0;
  const statusLines = [];

  results.forEach((result, index) => {
    const item = GEOJSON_FILES[index];

    if (result.status === 'fulfilled') {
      const layerInfo = result.value.layerInfo;
      loadedLayers++;
      statusLines.push(`${item.label}: ${layerInfo.count} נקודות`);
    } else {
      statusLines.push(`${item.label}: שגיאה בטעינה`);
      console.error(`Israel layer load failed: ${item.israelFile}`, result.reason);
    }
  });

  markLayerListDirty();
  fitIsraelView();
  setStatus(buildStatusText(false, statusLines));

  return statusLines;
}

async function loadRestInBackground(statusLines) {
  for (const item of GEOJSON_FILES) {
    try {
      const result = await loadGeoJsonPart(item.restFile, item.label, item.visible, 'rest');
      const layerInfo = result.layerInfo;

      const lineIndex = statusLines.findIndex(line => line.startsWith(`${item.label}:`));
      const newLine = `${item.label}: ${layerInfo.count} נקודות`;
      if (lineIndex >= 0) statusLines[lineIndex] = newLine;
      else statusLines.push(newLine);

      updateLayerListCountsOnly();
      setStatus(buildStatusText(false, statusLines));
    } catch (err) {
      statusLines.push(`${item.label}: שגיאה בטעינה ברקע`);
      console.error(`Rest layer load failed: ${item.restFile}`, err);
      setStatus(buildStatusText(false, statusLines));
    }

    await waitForBrowser(BACKGROUND_REST_LOAD_DELAY_MS);
  }

  isRestLoadingComplete = true;

  if (typeof setWorldZoomBounds === 'function') {
    setWorldZoomBounds(allBounds);
  }

  if (typeof setWorldZoomButtonEnabled === 'function') {
    setWorldZoomButtonEnabled(true);
  }

  updateLayerListCountsOnly();
  setStatus(buildStatusText(true, statusLines));
}

async function initMap() {
  try {
    if (typeof initHeaderWorldZoomButton === 'function') {
      initHeaderWorldZoomButton(map, 'worldZoomBtn');
      setWorldZoomButtonEnabled(false);
    }

    const statusLines = await loadIsraelFirst();

    // לא מחכים ל-rest. המפה כבר מוצגת עם נקודות ישראל.
    setTimeout(() => {
      loadRestInBackground(statusLines).catch(err => {
        console.error(err);
        setStatus('שגיאה בטעינת הנקודות ברקע: ' + err.message);
      });
    }, 0);
  } catch (err) {
    console.error(err);
    setStatus('שגיאה כללית בטעינת השכבות');
    alert('שגיאה בטעינת השכבות: ' + err.message);
  }
}
function createExpandToggle(isOpen = false) {
  const btn = document.createElement('button');
  btn.className = 'tree-toggle-btn';
  btn.textContent = isOpen ? '▼' : '▶';

  btn.addEventListener('click', () => {
    const open = btn.textContent === '▼';
    btn.textContent = open ? '▶' : '▼';
  });

  return btn;
}
