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
    maxZoom: 19
});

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

function popupTransect(champClasse, champTaux, nomTaux) {
    return function (feature, layer) {
        const p = feature.properties || {};
        const taux = p[champTaux];
        layer.bindPopup(
            "<b>Transect :</b> " + (p.transect_id ?? "N/A") +
            "<br><b>Classe :</b> " + (p[champClasse] || "Non renseignée") +
            "<br><b>" + nomTaux + " :</b> " +
            (typeof taux === "number" ? taux.toFixed(3) + " m/an" : "Non disponible")
        );
    };
}

const couchesEPR = L.geoJSON(null, {
    style: styleParClasse("Classe_EPR"),
    onEachFeature: popupTransect("Classe_EPR", "EPR_m_an", "EPR")
});

const couchesLRR = L.geoJSON(null, {
    style: styleParClasse("Classe_LRR"),
    onEachFeature: popupTransect("Classe_LRR", "LRR_m_an", "LRR")
});

/* Décompression des fichiers GeoJSON compressés en GZIP */
async function lireGeoJSONGzip(reponse) {
    if (!("DecompressionStream" in window)) {
        throw new Error("Ce navigateur ne prend pas en charge la décompression GZIP. Utilisez une version récente de Chrome ou Edge.");
    }
    const flux = reponse.body.pipeThrough(new DecompressionStream("gzip"));
    const texte = await new Response(flux).text();
    return JSON.parse(texte);
}

async function chargerCouche(url, couche, nom) {
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error(nom + " : HTTP " + reponse.status);
    const donnees = await lireGeoJSONGzip(reponse);
    couche.addData(donnees);
    couche.addTo(map);
    console.log(nom + " : " + donnees.features.length + " entités chargées.");
    return donnees.features.length;
}

const fonds = {
    "OpenStreetMap": osm,
    "Image satellite": satellite
};

const couchesThematique = {
    "Classification EPR (m/an)": couchesEPR,
    "Classification LRR (m/an)": couchesLRR
};

L.control.layers(fonds, couchesThematique, { collapsed: false }).addTo(map);
L.control.scale({ imperial: false, metric: true }).addTo(map);

L.marker([latitude, longitude])
    .addTo(map)
    .bindPopup("<b>Langue de Barbarie</b><br>Saint-Louis, Sénégal<br>Zone d'étude du projet.");

const status = document.getElementById("map-status");

Promise.all([
    chargerCouche("data/Classification_EPR_Langue_Barbarie_WGS84.geojson.gz", couchesEPR, "Classification EPR"),
    chargerCouche("data/Classification_LRR_Langue_Barbarie_WGS84.geojson.gz", couchesLRR, "Classification LRR")
]).then(([nEPR, nLRR]) => {
    if (status) status.textContent =
        "Données chargées : " + nEPR + " transects EPR et " + nLRR +
        " transects LRR. Activez ou désactivez les couches avec le contrôle en haut à droite.";
}).catch(erreur => {
    console.error(erreur);
    if (status) status.textContent =
        "Carte de base chargée. Importez les deux fichiers .geojson.gz dans data/. Erreur : " + erreur.message;
});

setTimeout(() => map.invalidateSize(), 300);
