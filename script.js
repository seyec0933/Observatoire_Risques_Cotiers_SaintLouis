/* ==========================================
   OBSERVATOIRE DES RISQUES COTIERS
   LANGUE DE BARBARIE - SAINT-LOUIS
========================================== */

if (typeof L === "undefined") {
    const status = document.getElementById("map-status");
    if (status) status.textContent = "Erreur : Leaflet n'a pas été chargé.";
    throw new Error("Leaflet indisponible.");
}

const latitude = 16.032;
const longitude = -16.515;

const map = L.map("map", {
    center: [latitude, longitude],
    zoom: 13,
    minZoom: 8,
    maxZoom: 19,
    preferCanvas: true
});

map.createPane("ndviPane");
map.getPane("ndviPane").style.zIndex = 350;

const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19
});

const satellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    { attribution: "Tiles &copy; Esri", maxZoom: 19 }
);

osm.addTo(map);

const couleursClasses = {
    "Forte erosion": "#b2182b",
    "Erosion moderee": "#ef8a62",
    "Stabilite": "#fdd835",
    "Accretion moderee": "#a6d96a",
    "Forte accretion": "#1a9850"
};

function styleParClasse(champClasse) {
    return function (feature) {
        const classe = (feature.properties || {})[champClasse] || "Non classe";
        return {
            color: couleursClasses[classe] || "#555555",
            weight: 2,
            opacity: 0.85
        };
    };
}

function popupClassification(champClasse, champTaux, nomTaux) {
    return function (feature, layer) {
        const p = feature.properties || {};
        const taux = Number(p[champTaux]);
        const tauxTexte = Number.isFinite(taux) ? taux.toFixed(3) + " m/an" : "Non disponible";

        layer.bindPopup(
            "<b>Transect :</b> " + (p.transect_id ?? "N/A") +
            "<br><b>Classe :</b> " + (p[champClasse] || "Non renseignée") +
            "<br><b>" + nomTaux + " :</b> " + tauxTexte
        );
    };
}

const coucheEPR = L.geoJSON(null, {
    style: styleParClasse("Classe_EPR"),
    onEachFeature: popupClassification("Classe_EPR", "EPR_m_an", "EPR")
});

const coucheLRR = L.geoJSON(null, {
    style: styleParClasse("Classe_LRR"),
    onEachFeature: popupClassification("Classe_LRR", "LRR_m_an", "LRR")
});
 
/* Points de calcul EPR/LRR */
const couchePointsEPRLRR = L.geoJSON(null, {
    pointToLayer: function(feature, latlng) {
        return L.circleMarker(latlng, {
            radius: 4, color: "#542788", weight: 1,
            fillColor: "#8073ac", fillOpacity: 0.75
        });
    },
    onEachFeature: function(feature, layer) {
        const p = feature.properties || {};
        const lignes = Object.entries(p).slice(0, 18).map(([k,v]) =>
            "<br><b>" + String(k) + " :</b> " + String(v ?? "N/D")
        ).join("");
        layer.bindPopup("<b>Point EPR / LRR</b>" + lignes);
    }
});

const couleursVulnerabilite = {
    "Faible": "#1a9850",
    "Modérée": "#a6d96a",
    "Élevée": "#fdae61",
    "Très élevée": "#d73027",
    "Non déterminée": "#777777"
};
const coucheVulnerabilite = L.geoJSON(null, {
    style: function(feature) {
        const p = feature.properties || {};
        return {
            color: couleursVulnerabilite[p.Classe_vulnerabilite] || "#777777",
            weight: 2.5,
            opacity: 0.95
        };
    },
    onEachFeature: function(feature, layer) {
        const p = feature.properties || {};
        const fmt = v => Number.isFinite(Number(v)) ? Number(v).toFixed(3) : "N/D";
        layer.bindPopup(
            "<b>Transect vulnérabilité :</b> " + (p.transect_id ?? p.id ?? "N/D") +
            "<br><b>Classe :</b> " + (p.Classe_vulnerabilite || "Non déterminée") +
            "<br><b>Indice :</b> " + fmt(p.Indice_vulnerabilite) +
            "<br><b>EPR :</b> " + fmt(p.EPR_utilise_m_an) + " m/an" +
            "<br><b>ΔNDVI moyen :</b> " + fmt(p.Delta_NDVI_moyen) +
            "<br><b>Évolution végétation :</b> " + (p.Evolution_vegetation || "N/D")
        );
    }
});

/* Couche combinée : transects portant les indicateurs EPR et LRR */
const coucheTransects = L.geoJSON(null, {
    style: {
        color: "#245b9e",
        weight: 1,
        opacity: 0.65
    },
    onEachFeature: function (feature, layer) {
        const p = feature.properties || {};
        const epr = Number(p.EPR_m_an);
        const lrr = Number(p.LRR_m_an);
        const nsm = Number(p.NSM_m);

        layer.bindPopup(
            "<b>Transect :</b> " + (p.transect_id ?? "N/A") +
            "<br><b>NSM :</b> " + (Number.isFinite(nsm) ? nsm.toFixed(2) + " m" : "N/D") +
            "<br><b>EPR :</b> " + (Number.isFinite(epr) ? epr.toFixed(3) + " m/an" : "N/D") +
            " — " + (p.Classe_EPR || "Non classé") +
            "<br><b>LRR :</b> " + (Number.isFinite(lrr) ? lrr.toFixed(3) + " m/an" : "N/D") +
            " — " + (p.Classe_LRR || "Non classé") +
            "<br><b>Observations :</b> " + (p.nb_observations ?? "N/D")
        );
    }
});

/* Traits de côte annuels 2015–2025 */
const couleursAnnees = {
    2015: "#e41a1c",
    2016: "#377eb8",
    2017: "#4daf4a",
    2018: "#984ea3",
    2019: "#ff7f00",
    2020: "#a65628",
    2021: "#f781bf",
    2022: "#17becf",
    2023: "#bcbd22",
    2024: "#6a3d9a",
    2025: "#111111"
};

const couchesTraitsCote = {};
for (let annee = 2015; annee <= 2025; annee++) {
    const couleur = couleursAnnees[annee];
    couchesTraitsCote[annee] = L.geoJSON(null, {
        style: {
            color: couleur,
            weight: annee === 2025 ? 3.5 : 2.5,
            opacity: 0.9,
            dashArray: annee === 2025 ? null : "5 3"
        },
        onEachFeature: function (feature, layer) {
            layer.bindPopup("<b>Trait de côte</b><br>Année : " + annee);
        }
    });
}


/* Lecture et décompression des fichiers GeoJSON au format GZIP */
async function lireGeoJSONGzip(reponse) {
    const tampon = await reponse.arrayBuffer();
    const octets = new Uint8Array(tampon);
    const estGzip = octets.length >= 2 && octets[0] === 0x1f && octets[1] === 0x8b;

    let texte;
    if (estGzip) {
        if (!("DecompressionStream" in window)) {
            throw new Error("Ce navigateur ne sait pas décompresser les fichiers GZIP. Utilisez une version récente de Chrome, Edge ou Firefox.");
        }
        const flux = new Blob([tampon]).stream().pipeThrough(new DecompressionStream("gzip"));
        texte = await new Response(flux).text();
    } else {
        texte = new TextDecoder("utf-8").decode(tampon);
    }

    const donnees = JSON.parse(texte);
    if (!donnees || donnees.type !== "FeatureCollection" || !Array.isArray(donnees.features)) {
        throw new Error("Le fichier reçu n'est pas une FeatureCollection GeoJSON valide.");
    }
    return donnees;
}

async function chargerCouche(url, couche, nom, visible = true) {
    const reponse = await window.observatoirePrivateFile(url);

    if (!reponse.ok) {
        throw new Error(nom + " : impossible de télécharger le fichier (HTTP " + reponse.status + ").");
    }

    const donnees = await lireGeoJSONGzip(reponse);

    // Les GeoJSON EPR/LRR/points ont été produits en UTM 28N (EPSG:32628).
    // Leaflet attend des coordonnées géographiques WGS84 : reprojection à l'affichage.
    const crsDeclare = String(donnees.crs?.properties?.name || donnees.crs?.name || "").toUpperCase();
    const sourceGeographique = /4326|CRS84|WGS.?84/.test(crsDeclare);
    const sourceCRS = sourceGeographique ? "EPSG:4326" : "EPSG:32628";
    if (sourceCRS === "EPSG:32628") {
        if (typeof proj4 !== "function") {
            throw new Error(nom + " : reprojection EPSG:32628 impossible (proj4.js non chargé).");
        }
        proj4.defs("EPSG:32628", "+proj=utm +zone=28 +datum=WGS84 +units=m +no_defs +type=crs");
        couche.options.coordsToLatLng = function(coords) {
            const xy = proj4("EPSG:32628", "EPSG:4326", [coords[0], coords[1]]);
            return L.latLng(xy[1], xy[0], coords.length > 2 ? coords[2] : undefined);
        };
    } else {
        couche.options.coordsToLatLng = L.GeoJSON.coordsToLatLng;
    }
    couche.addData(donnees);

    if (visible) couche.addTo(map);

    console.log(nom + " : " + donnees.features.length + " entités chargées.");
    return donnees.features.length;
}

/* Fusion attributaire EPR/LRR par identifiant unique de transect.
   La géométrie EPR est conservée ; les géométries sont comparées et
   l'écart éventuel est signalé sans modifier les données sources. */
function construireTransectsCombines() {
    const eprFeatures = coucheEPR.toGeoJSON().features;
    const lrrFeatures = coucheLRR.toGeoJSON().features;
    const idOf = feature => {
        const p = feature && feature.properties || {};
        const value = p.transect_id ?? p.Transect_ID ?? p.transect ?? p.id ?? p.ID;
        return value === null || value === undefined ? "" : String(value).trim();
    };
    const indexUnique = features => {
        const mapId = new Map();
        const doublons = new Set();
        features.forEach(feature => {
            const id = idOf(feature);
            if (!id) return;
            if (mapId.has(id)) doublons.add(id);
            else mapId.set(id, feature);
        });
        doublons.forEach(id => mapId.delete(id));
        return {map: mapId, duplicates: doublons.size};
    };
    const epr = indexUnique(eprFeatures);
    const lrr = indexUnique(lrrFeatures);
    const combines = [];
    let geometriesDifferentes = 0;

    epr.map.forEach((featureEPR, id) => {
        const featureLRR = lrr.map.get(id);
        if (!featureLRR) return;
        const geomEPR = JSON.stringify(featureEPR.geometry || null);
        const geomLRR = JSON.stringify(featureLRR.geometry || null);
        const memeGeometrie = geomEPR === geomLRR;
        if (!memeGeometrie) geometriesDifferentes++;

        const properties = {
            ...(featureEPR.properties || {}),
            ...(featureLRR.properties || {}),
            transect_id: id,
            Correspondance_geometrie: memeGeometrie ? "Identique" : "Différente"
        };
        combines.push({
            type: "Feature",
            geometry: featureEPR.geometry,
            properties
        });
    });

    coucheTransects.clearLayers();
    if (combines.length) {
        coucheTransects.addData({type: "FeatureCollection", features: combines});
    }
    console.info("Fusion EPR/LRR", {
        epr: eprFeatures.length,
        lrr: lrrFeatures.length,
        combines: combines.length,
        doublonsEPR: epr.duplicates,
        doublonsLRR: lrr.duplicates,
        geometriesDifferentes
    });
    return {
        count: combines.length,
        geometriesDifferentes,
        doublonsEPR: epr.duplicates,
        doublonsLRR: lrr.duplicates
    };
}

/* Fonds cartographiques */
const fonds = {
    "OpenStreetMap": osm,
    "Image satellite": satellite
};

/* Couches thématiques */
const couchesThematiques = {
    "Classification EPR (m/an)": coucheEPR,
    "Classification LRR (m/an)": coucheLRR,
    "Points de calcul EPR / LRR": couchePointsEPRLRR,
    "Vulnérabilité côtière (EPR + ΔNDVI)": coucheVulnerabilite,
    "Transects EPR + LRR": coucheTransects,
    "Trait de côte 2015": couchesTraitsCote[2015],
    "Trait de côte 2016": couchesTraitsCote[2016],
    "Trait de côte 2017": couchesTraitsCote[2017],
    "Trait de côte 2018": couchesTraitsCote[2018],
    "Trait de côte 2019": couchesTraitsCote[2019],
    "Trait de côte 2020": couchesTraitsCote[2020],
    "Trait de côte 2021": couchesTraitsCote[2021],
    "Trait de côte 2022": couchesTraitsCote[2022],
    "Trait de côte 2023": couchesTraitsCote[2023],
    "Trait de côte 2024": couchesTraitsCote[2024],
    "Trait de côte 2025": couchesTraitsCote[2025]
};

const controleCouches = L.control.layers(fonds, couchesThematiques, { collapsed: false }).addTo(map);

/* Contrôle d'opacité des fonds OpenStreetMap et satellite */
const controleOpacite = L.control({ position: "topright" });

controleOpacite.onAdd = function () {
    const conteneur = L.DomUtil.create("div", "leaflet-control controle-opacite-fond");
    conteneur.style.cssText = [
        "background:#fff",
        "padding:9px 11px",
        "border-radius:5px",
        "box-shadow:0 1px 5px rgba(0,0,0,.35)",
        "min-width:170px",
        "font:12px/1.4 Arial,sans-serif"
    ].join(";");

    conteneur.innerHTML =
        '<label for="opacite-fond" style="display:block;font-weight:600;margin-bottom:5px;">Opacité du fond : <span id="valeur-opacite-fond">100%</span></label>' +
        '<input id="opacite-fond" type="range" min="0" max="100" value="100" step="5" style="width:100%;cursor:pointer;">';

    L.DomEvent.disableClickPropagation(conteneur);
    L.DomEvent.disableScrollPropagation(conteneur);

    const curseur = conteneur.querySelector("#opacite-fond");
    const valeur = conteneur.querySelector("#valeur-opacite-fond");

    L.DomEvent.on(curseur, "input", function () {
        const opacite = Number(curseur.value) / 100;
        osm.setOpacity(opacite);
        satellite.setOpacity(opacite);
        valeur.textContent = curseur.value + "%";
    });

    return conteneur;
};

controleOpacite.addTo(map);


/* Raster NDVI 2025 : lecture du GeoTIFF et rendu dans Leaflet */
let coucheNDVI = null;
let coucheNDVIClasses = null;
const urlNDVI = "data/NDVI_Langue_Barbarie_2025_Complet.tif";

function activerSyntheseNDVIEPR(activer) {
    if (activer) {
        if (coucheNDVIClasses && !map.hasLayer(coucheNDVIClasses)) coucheNDVIClasses.addTo(map);
        if (!map.hasLayer(coucheEPR)) coucheEPR.addTo(map);
        if (map.hasLayer(coucheNDVI)) map.removeLayer(coucheNDVI);
    } else {
        if (coucheNDVIClasses && map.hasLayer(coucheNDVIClasses)) map.removeLayer(coucheNDVIClasses);
        if (coucheNDVI && !map.hasLayer(coucheNDVI)) coucheNDVI.addTo(map);
    }
    const bouton = document.getElementById("btn-synthese-ndvi-epr");
    const etiquette = document.getElementById("synthesis-status");
    if (bouton) {
        bouton.setAttribute("aria-pressed", activer ? "true" : "false");
        bouton.textContent = activer ? "Désactiver la synthèse EPR + NDVI" : "Afficher la synthèse EPR + NDVI";
    }
    if (etiquette) {
        etiquette.textContent = activer
            ? "Synthèse active : NDVI classé sous les transects EPR. Réglez l'opacité du NDVI pour comparer les deux informations."
            : "Mode de synthèse désactivé.";
    }
}

const boutonSynthese = document.getElementById("btn-synthese-ndvi-epr");
if (boutonSynthese) {
    boutonSynthese.addEventListener("click", () => {
        activerSyntheseNDVIEPR(boutonSynthese.getAttribute("aria-pressed") !== "true");
    });
}

function classeNDVI(valeur) {
    if (valeur < 0.10) return "Végétation très faible ou absente";
    if (valeur < 0.30) return "Végétation faible";
    if (valeur < 0.50) return "Végétation modérée";
    return "Végétation dense";
}

function couleurClasseNDVI(valeur) {
    if (valeur < 0.10) return "#d8b365";
    if (valeur < 0.30) return "#f6e8c3";
    if (valeur < 0.50) return "#7fcdbb";
    return "#238b45";
}

function couleurNDVI(valeur) {
    const stops = [
        { v: -1.0, c: [140, 81, 10] },
        { v: -0.2, c: [216, 179, 101] },
        { v:  0.0, c: [246, 232, 195] },
        { v:  0.2, c: [199, 234, 229] },
        { v:  0.5, c: [90, 180, 172] },
        { v:  0.8, c: [1, 102, 94] },
        { v:  1.0, c: [0, 68, 45] }
    ];
    const v = Math.max(-1, Math.min(1, valeur));
    let i = 0;
    while (i < stops.length - 2 && v > stops[i + 1].v) i++;
    const a = stops[i], b = stops[i + 1];
    const t = (v - a.v) / (b.v - a.v);
    const rgb = a.c.map((canal, index) => Math.round(canal + (b.c[index] - canal) * t));
    return "rgb(" + rgb.join(",") + ")";
}

const couchesRastersPrivees = {};
// Alias de compatibilité avec les anciennes versions du script.
const couchesRastersPrive = couchesRastersPrivees;
const opaciteRaster = () => {
    const curseur = document.getElementById("ndvi-opacity");
    return curseur ? Number(curseur.value) / 100 : 0.75;
};

function couleurEvolutionNDVI(v) {
    if (v <= -0.30) return "#a50026";
    if (v <= -0.15) return "#f46d43";
    if (v < -0.05) return "#fdae61";
    if (v < 0.05) return "#ffffbf";
    if (v < 0.15) return "#a6d96a";
    if (v < 0.30) return "#66bd63";
    return "#006837";
}

async function chargerRasterPrive(nomFichier, nomCouche, type) {
    if (typeof parseGeoraster !== "function" || typeof GeoRasterLayer === "undefined") {
        throw new Error("Les bibliothèques GeoTIFF ne sont pas disponibles.");
    }
    const response = await window.observatoirePrivateFile(nomFichier);
    if (!response.ok) throw new Error(nomFichier + " : HTTP " + response.status);
    const raster = await parseGeoraster(await response.arrayBuffer());
    if (!raster || !raster.values || !raster.values.length) {
        throw new Error(nomFichier + " : raster vide ou illisible.");
    }
    const noData = raster.noDataValue;
    const max = Number(raster.maxs && raster.maxs[0]);
    const min = Number(raster.mins && raster.mins[0]);
    const scale = type === "ndvi" && Number.isFinite(max) && Math.abs(max) > 1.5 ? 10000 : 1;

    const layer = new GeoRasterLayer({
        georaster: raster,
        pane: "ndviPane",
        opacity: opaciteRaster(),
        resolution: 256,
        pixelValuesToColorFn: function(values) {
            const raw = values && Number(values[0]);
            if (!Number.isFinite(raw) || (noData !== null && noData !== undefined && raw === noData)) {
                return "rgba(0,0,0,0)";
            }
            const value = raw / scale;
            if (type === "ndvi") {
                if (value < -1.05 || value > 1.05) return "rgba(0,0,0,0)";
                return couleurNDVI(value);
            }
            if (type === "vegetation") {
                const classes = {
                    0: "#d9d9d9", 1: "#d8b365", 2: "#f6e8c3",
                    3: "#7fcdbb", 4: "#238b45"
                };
                return classes[Math.round(raw)] || couleurClasseNDVI(value);
            }
            if (type === "evolution") {
                return couleurEvolutionNDVI(value);
            }
            return "#238b45";
        }
    });
    couchesRastersPrive[nomCouche] = layer;
    controleCouches.addOverlay(layer, nomCouche);
    console.log(nomCouche + " chargé", {min, max, raster});
    return {layer, min, max};
}

async function chargerCoucheNDVI() {
    const etiquette = document.getElementById("ndvi-status");
    try {
        if (etiquette) etiquette.textContent = "Chargement des rasters NDVI privés…";
        const jobs = [
            ["NDVI_Langue_Barbarie_2015_20m.tif", "NDVI continu 2015", "ndvi"],
            ["NDVI_Langue_Barbarie_2025_20m.tif", "NDVI continu 2025 (20 m)", "ndvi"],
            ["Evolution_NDVI_2015_2025 (1).tif", "Évolution ΔNDVI 2015–2025", "evolution"],
            ["Classification_Evolution_Vegetation.tif", "Classification évolution végétation", "vegetation"]
        ];
        const results = await Promise.allSettled(jobs.map(([file,label,type]) =>
            chargerRasterPrive(file,label,type)
        ));

        const failures = [];
        results.forEach((result,index) => {
            if (result.status === "fulfilled") {
                const [file,label] = jobs[index];
                if (file === "NDVI_Langue_Barbarie_2025_20m.tif") {
                    coucheNDVI = result.value.layer;
                    coucheNDVI.addTo(map);
                }
                if (file === "Classification_Evolution_Vegetation.tif") {
                    coucheNDVIClasses = result.value.layer;
                }
            } else {
                failures.push(jobs[index][1] + " : " + result.reason.message);
                console.error("Échec raster " + jobs[index][1], result.reason);
            }
        });

        // Le NDVI complet reste disponible en couche distincte si l'utilisateur souhaite le comparer.
        try {
            const full = await chargerRasterPrive(
                "NDVI_Langue_Barbarie_2025_Complet.tif",
                "NDVI 2025 complet",
                "ndvi"
            );
            couchesRastersPrivees["NDVI 2025 complet"] = full.layer;
        } catch (error) {
            failures.push("NDVI 2025 complet : " + error.message);
        }

        const slider = document.getElementById("ndvi-opacity");
        const output = document.getElementById("ndvi-opacity-value");
        if (slider && !slider.dataset.rasterBound) {
            slider.dataset.rasterBound = "1";
            slider.addEventListener("input", () => {
                const opacity = opaciteRaster();
                Object.values(couchesRastersPrivees).forEach(layer => layer.setOpacity(opacity));
                if (output) output.textContent = slider.value + " %";
            });
        }
        if (etiquette) {
            etiquette.textContent = failures.length
                ? "Rasters chargés partiellement. " + failures.join(" | ")
                : "NDVI 2015, NDVI 2025, ΔNDVI et classification végétale chargés.";
        }
        return results;
    } catch (error) {
        if (etiquette) etiquette.textContent = "Erreur NDVI : " + error.message;
        throw error;
    }
}

/* Navigation temporelle : une seule année est affichée à la fois */
const curseurAnnee = document.getElementById("shoreline-slider");
const etiquetteAnnee = document.getElementById("shoreline-year");
const descriptionAnnee = document.getElementById("shoreline-description");
const boutonLecture = document.getElementById("shoreline-play");
let minuterieEvolution = null;

function afficherAnneeTraitCote(annee) {
    const anneeChoisie = Math.max(2015, Math.min(2025, Number(annee)));
    for (let anneeCourante = 2015; anneeCourante <= 2025; anneeCourante++) {
        const couche = couchesTraitsCote[anneeCourante];
        if (map.hasLayer(couche)) map.removeLayer(couche);
    }

    const coucheChoisie = couchesTraitsCote[anneeChoisie];
    if (coucheChoisie && coucheChoisie.getLayers().length > 0) {
        coucheChoisie.addTo(map);
    }

    if (curseurAnnee) curseurAnnee.value = String(anneeChoisie);
    if (etiquetteAnnee) etiquetteAnnee.textContent = String(anneeChoisie);
    if (descriptionAnnee) {
        const disponible = coucheChoisie && coucheChoisie.getLayers().length > 0;
        descriptionAnnee.textContent = disponible
            ? "Année affichée : " + anneeChoisie
            : "Trait de côte " + anneeChoisie + " en attente de chargement.";
    }
}

function arreterLectureEvolution() {
    if (minuterieEvolution !== null) {
        window.clearInterval(minuterieEvolution);
        minuterieEvolution = null;
    }
    if (boutonLecture) {
        boutonLecture.textContent = "▶ Lire l'évolution";
        boutonLecture.setAttribute("aria-pressed", "false");
    }
}

function demarrerLectureEvolution() {
    if (!curseurAnnee) return;
    arreterLectureEvolution();
    if (Number(curseurAnnee.value) >= 2025) curseurAnnee.value = "2015";
    afficherAnneeTraitCote(curseurAnnee.value);
    if (boutonLecture) {
        boutonLecture.textContent = "Ⅱ Mettre en pause";
        boutonLecture.setAttribute("aria-pressed", "true");
    }
    minuterieEvolution = window.setInterval(() => {
        const prochaineAnnee = Number(curseurAnnee.value) + 1;
        if (prochaineAnnee > 2025) {
            arreterLectureEvolution();
            return;
        }
        afficherAnneeTraitCote(prochaineAnnee);
        if (prochaineAnnee === 2025) arreterLectureEvolution();
    }, 1200);
}

if (curseurAnnee) {
    curseurAnnee.addEventListener("input", () => {
        arreterLectureEvolution();
        afficherAnneeTraitCote(curseurAnnee.value);
    });
}
if (boutonLecture) {
    boutonLecture.addEventListener("click", () => {
        if (minuterieEvolution !== null) arreterLectureEvolution();
        else demarrerLectureEvolution();
    });
}


L.control.scale({ imperial: false, metric: true }).addTo(map);

L.marker([latitude, longitude])
    .addTo(map)
    .bindPopup("<b>Langue de Barbarie</b><br>Saint-Louis, Sénégal<br>Zone d'étude du projet.");

const status = document.getElementById("map-status");

function moyenneChamp(features, champ) {
    const valeurs = features.map(f => Number((f.properties || {})[champ])).filter(Number.isFinite);
    if (!valeurs.length) return null;
    return valeurs.reduce((a, b) => a + b, 0) / valeurs.length;
}

function afficherNombre(valeur) {
    return Number.isFinite(valeur) ? valeur.toLocaleString("fr-FR") : "N/D";
}

function remplirLegendeEtFiltre(features, champ, idLegende, idFiltre) {
    const classes = [...new Set(features.map(f => (f.properties || {})[champ]).filter(Boolean))].sort();
    const legende = document.getElementById(idLegende);
    const filtre = document.getElementById(idFiltre);
    if (!legende || !filtre) return;

    legende.replaceChildren();
    filtre.querySelectorAll("option:not(:first-child)").forEach(option => option.remove());

    classes.forEach(classe => {
        const couleur = couleursClasses[classe] || "#555555";
        const item = document.createElement("li");
        const swatch = document.createElement("span");
        swatch.className = "legend-swatch";
        swatch.style.backgroundColor = couleur;
        item.append(swatch, document.createTextNode(classe));
        legende.appendChild(item);

        const option = document.createElement("option");
        option.value = classe;
        option.textContent = classe;
        filtre.appendChild(option);
    });
}

let graphiqueClasses = null;

function compterClasses(features, champ) {
    const compte = {};
    features.forEach(feature => {
        const classe = (feature.properties || {})[champ] || "Non classé";
        compte[classe] = (compte[classe] || 0) + 1;
    });
    return compte;
}

function actualiserGraphiqueClasses(featuresEPR, featuresLRR) {
    const canvas = document.getElementById("chart-classes");
    if (!canvas) return;
    if (typeof Chart === "undefined") {
        const parent = canvas.parentElement;
        if (parent) {
            const message = document.createElement("p");
            message.className = "chart-caption";
            message.textContent = "Le graphique n'est pas disponible : la bibliothèque Chart.js n'a pas été chargée.";
            canvas.replaceWith(message);
        }
        return;
    }

    const epr = compterClasses(featuresEPR, "Classe_EPR");
    const lrr = compterClasses(featuresLRR, "Classe_LRR");
    const classes = [...new Set([...Object.keys(epr), ...Object.keys(lrr)])];
    const valeursEPR = classes.map(classe => epr[classe] || 0);
    const valeursLRR = classes.map(classe => lrr[classe] || 0);

    if (graphiqueClasses) graphiqueClasses.destroy();
    graphiqueClasses = new Chart(canvas, {
        type: "bar",
        data: {
            labels: classes,
            datasets: [
                { label: "EPR", data: valeursEPR, backgroundColor: "rgba(2, 132, 199, 0.75)", borderColor: "#075985", borderWidth: 1 },
                { label: "LRR", data: valeursLRR, backgroundColor: "rgba(22, 163, 74, 0.70)", borderColor: "#166534", borderWidth: 1 }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                y: { beginAtZero: true, ticks: { precision: 0 }, title: { display: true, text: "Nombre de transects" } },
                x: { title: { display: true, text: "Classe de dynamique côtière" } }
            },
            plugins: {
                legend: { position: "top" },
                tooltip: { mode: "index", intersect: false }
            }
        }
    });
}

function rechercherTransect() {
    const input = document.getElementById("transect-search-input");
    const resultat = document.getElementById("transect-search-result");
    if (!input || !resultat) return;

    const recherche = input.value.trim().toLocaleLowerCase("fr");
    if (!recherche) {
        resultat.textContent = "Veuillez saisir un identifiant de transect.";
        return;
    }

    const couches = [coucheTransects, coucheEPR, coucheLRR];
    let trouve = null;
    let identifiantTrouve = "";

    for (const couche of couches) {
        couche.eachLayer(layer => {
            if (trouve) return;
            const p = layer.feature && layer.feature.properties || {};
            const identifiant = p.transect_id ?? p.Transect_ID ?? p.transect ?? p.id ?? p.ID;
            if (identifiant !== undefined && String(identifiant).toLocaleLowerCase("fr") === recherche) {
                trouve = layer;
                identifiantTrouve = String(identifiant);
            }
        });
        if (trouve) break;
    }

    if (!trouve) {
        resultat.textContent = "Aucun transect correspondant à « " + input.value.trim() + " » n'a été trouvé dans les couches chargées.";
        return;
    }

    if (!map.hasLayer(trouve)) {
        const coucheParent = couches.find(couche => {
            let contient = false;
            couche.eachLayer(layer => { if (layer === trouve) contient = true; });
            return contient;
        });
        if (coucheParent) coucheParent.addTo(map);
    }

    if (typeof trouve.getBounds === "function" && trouve.getBounds().isValid()) {
        map.fitBounds(trouve.getBounds(), { padding: [35, 35], maxZoom: 17 });
    } else if (typeof trouve.getLatLng === "function") {
        map.setView(trouve.getLatLng(), 17);
    }
    if (typeof trouve.openPopup === "function") trouve.openPopup();
    resultat.textContent = "Transect " + identifiantTrouve + " localisé sur la carte.";
}

const boutonRecherche = document.getElementById("transect-search-button");
const champRecherche = document.getElementById("transect-search-input");
if (boutonRecherche) boutonRecherche.addEventListener("click", rechercherTransect);
if (champRecherche) champRecherche.addEventListener("keydown", event => {
    if (event.key === "Enter") rechercherTransect();
});

function appliquerFiltre(couche, champ, valeur) {
    couche.eachLayer(layer => {
        const classe = (layer.feature && layer.feature.properties || {})[champ];
        const visible = !valeur || classe === valeur;
        if (layer.setStyle) layer.setStyle({ opacity: visible ? 0.9 : 0.08, fillOpacity: visible ? 0.7 : 0.04 });
        if (visible && layer.getElement) {
            const element = layer.getElement();
            if (element) element.style.pointerEvents = "";
        }
    });
}

function actualiserTableauDeBord() {
    const epr = coucheEPR.toGeoJSON().features;
    const lrr = coucheLRR.toGeoJSON().features;
    const transects = coucheTransects.toGeoJSON().features;
    const valeurs = {
        "stat-epr": epr.length,
        "stat-lrr": lrr.length,
        "stat-transects": transects.length,
        "stat-epr-mean": moyenneChamp(epr, "EPR_m_an"),
        "stat-lrr-mean": moyenneChamp(lrr, "LRR_m_an")
    };

    Object.entries(valeurs).forEach(([id, valeur]) => {
        const element = document.getElementById(id);
        if (!element) return;
        element.textContent = id.endsWith("-mean") && Number.isFinite(valeur)
            ? valeur.toFixed(3).replace(".", ",") + " m/an"
            : id.endsWith("-mean") ? "N/D" : afficherNombre(valeur);
    });

    remplirLegendeEtFiltre(epr, "Classe_EPR", "legend-epr", "filter-epr");
    remplirLegendeEtFiltre(lrr, "Classe_LRR", "legend-lrr", "filter-lrr");
    actualiserGraphiqueClasses(epr, lrr);
}

const selectEPR = document.getElementById("filter-epr");
const selectLRR = document.getElementById("filter-lrr");
if (selectEPR) selectEPR.addEventListener("change", () => appliquerFiltre(coucheEPR, "Classe_EPR", selectEPR.value));
if (selectLRR) selectLRR.addEventListener("change", () => appliquerFiltre(coucheLRR, "Classe_LRR", selectLRR.value));
const resetFilters = document.getElementById("reset-filters");
if (resetFilters) resetFilters.addEventListener("click", () => {
    if (selectEPR) selectEPR.value = "";
    if (selectLRR) selectLRR.value = "";
    appliquerFiltre(coucheEPR, "Classe_EPR", "");
    appliquerFiltre(coucheLRR, "Classe_LRR", "");
});

async function demarrerChargement() {
    if (status) status.textContent = "Chargement des données géographiques privées…";
    const tasks = [
        {name:"Classification EPR", run:() => chargerCouche("Classification_EPR_Langue_Barbarie.geojson", coucheEPR, "Classification EPR")},
        {name:"Classification LRR", run:() => chargerCouche("Classification_LRR_Langue_Barbarie.geojson", coucheLRR, "Classification LRR")},
        {name:"Points de calcul EPR / LRR", run:() => chargerCouche("Points_EPR_LRR.geojson", couchePointsEPRLRR, "Points de calcul EPR / LRR")},
        {name:"Vulnérabilité côtière EPR + ΔNDVI", run:() => chargerCouche("Vulnerabilite_Langue_Barbarie_2015_2025.geojson", coucheVulnerabilite, "Vulnérabilité côtière EPR + ΔNDVI")},
        {name:"Rasters NDVI et végétation", run:() => chargerCoucheNDVI()}
    ];
    for (let year=2015; year<=2025; year++) {
        tasks.push({
            name:"Trait de côte "+year,
            run:() => chargerCouche(
                "Trait_Cote_Langue_Barbarie_"+year+".geojson",
                couchesTraitsCote[year],
                "Trait de côte "+year,
                year===2025
            )
        });
    }

    const results = await Promise.allSettled(tasks.map(task => task.run()));
    const lines = results.map((result,index) => {
        if (result.status === "fulfilled") {
            return tasks[index].name + " : chargé";
        }
        console.error("Erreur "+tasks[index].name, result.reason);
        return tasks[index].name + " : échec ("+(result.reason?.message || result.reason)+")";
    });

    const fusion = construireTransectsCombines();
    actualiserTableauDeBord();
    afficherAnneeTraitCote(curseurAnnee ? curseurAnnee.value : 2025);
    const successes = results.filter(r => r.status === "fulfilled").length;
    if (status) {
        status.textContent = (successes === tasks.length
            ? "Couches disponibles chargées depuis le stockage privé. "
            : "Chargement partiel des données privées. ")
            + "Transects EPR/LRR appariés par identifiant : " + fusion.count
            + " ; géométries différentes : " + fusion.geometriesDifferentes
            + " ; doublons ignorés (EPR/LRR) : " + fusion.doublonsEPR + "/" + fusion.doublonsLRR
            + ". Vérifiez les lignes d'état ci-dessous pour chaque couche, notamment le transfert du GeoJSON de vulnérabilité. "
            + lines.join(" | ");
    }
}

demarrerChargement().catch(erreur => {
    console.error("Erreur générale :", erreur);
    if (status) status.textContent = "Erreur lors du chargement de la carte : " + erreur.message;
});

setTimeout(() => map.invalidateSize(), 300);
