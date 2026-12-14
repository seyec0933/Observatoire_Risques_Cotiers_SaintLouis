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

/* Lecture et décompression des fichiers GeoJSON au format GZIP */
async function lireGeoJSONGzip(reponse) {
    if (!("DecompressionStream" in window)) {
        throw new Error("Décompression GZIP non prise en charge. Mettez Chrome ou Edge à jour.");
    }

    const fluxDecompresse = new Response(
        new Blob([await reponse.arrayBuffer()])
            .stream()
            .pipeThrough(new DecompressionStream("gzip"))
    );

    const texte = await fluxDecompresse.text();
    const donnees = JSON.parse(texte);

    if (!donnees || donnees.type !== "FeatureCollection" || !Array.isArray(donnees.features)) {
        throw new Error("Le fichier reçu n'est pas une FeatureCollection GeoJSON valide.");
    }

    return donnees;
}

async function chargerCouche(url, couche, nom, visible = true) {
    const reponse = await fetch(url, { cache: "no-store" });

    if (!reponse.ok) {
        throw new Error(nom + " : impossible de télécharger le fichier (HTTP " + reponse.status + ").");
    }

    const donnees = await lireGeoJSONGzip(reponse);
    couche.addData(donnees);

    if (visible) couche.addTo(map);

    console.log(nom + " : " + donnees.features.length + " entités chargées.");
    return donnees.features.length;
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
    "Transects EPR + LRR": coucheTransects
};

L.control.layers(fonds, couchesThe matiques, { collapsed: false }).addTo(map);
L.control.scale({ imperial: false, metric: true }).addTo(map);

L.marker([latitude, longitude])
    .addTo(map)
    .bindPopup("<b>Langue de Barbarie</b><br>Saint-Louis, Sénégal<br>Zone d'étude du projet.");

const status = document.getElementById("map-status");

async function demarrerChargement() {
    if (status) status.textContent = "Chargement des données géographiques…";

    const resultats = await Promise.allSettled([
        chargerCouche("data/Classification_EPR_Langue_Barbarie_WGS84.geojson.gz", coucheEPR, "Classification EPR"),
        chargerCouche("data/Classification_LRR_Langue_Barbarie_WGS84.geojson.gz", coucheLRR, "Classification LRR"),
        chargerCouche("data/Transects_EPR_LRR.geojson.gz", coucheTransects, "Transects EPR + LRR", false)
    ]);

    const noms = ["EPR", "LRR", "Transects EPR + LRR"];
    const lignes = [];

    resultats.forEach((resultat, index) => {
        if (resultat.status === "fulfilled") {
            lignes.push(noms[index] + " : " + resultat.value + " entités chargées");
        } else {
            console.error("Erreur " + noms[index] + " :", resultat.reason);
            lignes.push(noms[index] + " : ERREUR (" + resultat.reason.message + ")");
        }
    });

    const nbReussites = resultats.filter(r => r.status === "fulfilled").length;

    if (status) {
        status.textContent = nbReussites === 3
            ? "Toutes les données sont chargées. " + lignes.join(" | ") + "."
            : "Chargement partiel des données. " + lignes.join(" | ");
    }
}

demarrerChargement().catch(erreur => {
    console.error("Erreur générale :", erreur);
    if (status) status.textContent = "Erreur lors du chargement de la carte : " + erreur.message;
});

setTimeout(() => map.invalidateSize(), 300);
