/* ==========================================
   OBSERVATOIRE DES RISQUES COTIERS
   LANGUE DE BARBARIE - SAINT-LOUIS
========================================== */

if (typeof L === "undefined") {
    const status = document.getElementById("map-status");
    if (status) status.textContent = "Erreur : Leaflet n'a pas été chargé.";
    throw new Error("Leaflet indisponible.");
}

/* 1. ZONE D'ETUDE */
const latitude = 16.032;
const longitude = -16.515;

/* 2. CREATION DE LA CARTE */
const map = L.map("map", {
    center: [latitude, longitude],
    zoom: 13,
    minZoom: 8,
    maxZoom: 19
});

/* 3. FONDS CARTOGRAPHIQUES */
const osm = L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 19
    }
);

const satellite = L.tileLayer(
    "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    {
        attribution: "Tiles &copy; Esri",
        maxZoom: 19
    }
);

osm.addTo(map);

/* 4. COULEURS DES CLASSES */
const couleursClasses = {
    "Forte erosion": "#b2182b",
    "Erosion moderee": "#ef8a62",
    "Stabilite": "#fdd835",
    "Accretion moderee": "#a6d96a",
    "Forte accretion": "#1a9850"
};

function styleParClasse(champClasse) {
    return function (feature) {
        const classe = feature.properties[champClasse] || "Non classe";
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
        const classe = p[champClasse] || "Non renseignée";
        const taux = p[champTaux];
        const tauxTexte = (typeof taux === "number")
            ? taux.toFixed(3) + " m/an"
            : "Non disponible";

        layer.bindPopup(
            "<b>Transect : </b>" + (p.transect_id ?? "N/A") +
            "<br><b>Classe : </b>" + classe +
            "<br><b>" + nomTaux + " : </b>" + tauxTexte
        );
    };
}

/* 5. CHARGEMENT DES DEUX COUCHES GEOJSON */
const couchesEPR = L.geoJSON(null, {
    style: styleParClasse("Classe_EPR"),
    onEachFeature: popupTransect("Classe_EPR", "EPR_m_an", "EPR")
});

const couchesLRR = L.geoJSON(null, {
    style: styleParClasse("Classe_LRR"),
    onEachFeature: popupTransect("Classe_LRR", "LRR_m_an", "LRR")
});

async function chargerCouche(url, couche, nom) {
    try {
        const reponse = await fetch(url);
        if (!reponse.ok) {
            throw new Error("HTTP " + reponse.status);
        }
        const donnees = await reponse.json();
        couche.addData(donnees);
        couche.addTo(map);
        console.log(nom + " : " + donnees.features.length + " entités chargées.");
        return donnees.features.length;
    } catch (erreur) {
        console.error("Erreur de chargement " + nom + " :", erreur);
        throw new Error(nom + " : " + erreur.message);
    }
}

/* 6. CONTROLES DES COUCHES */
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

/* 7. MARQUEUR DE LA ZONE D'ETUDE */
L.marker([latitude, longitude])
    .addTo(map)
    .bindPopup("<b>Langue de Barbarie</b><br>Saint-Louis, Sénégal<br>Zone d'étude du projet.");

/* 8. CHARGEMENT DES DONNEES ET MESSAGE D'ETAT */
const status = document.getElementById("map-status");

Promise.all([
    chargerCouche("data/Classification_EPR_Langue_Barbarie_WGS84.geojson", couchesEPR, "Classification EPR"),
    chargerCouche("data/Classification_LRR_Langue_Barbarie_WGS84.geojson", couchesLRR, "Classification LRR")
]).then((resultats) => {
    if (status) {
        status.textContent = "Carte chargée : " + resultats[0] +
            " transects EPR et " + resultats[1] +
            " transects LRR. Utilisez le contrôle des couches pour les afficher.";
    }
}).catch((erreur) => {
    if (status) {
        status.textContent = "Carte de base chargée, mais les données GeoJSON ne sont pas encore disponibles. Vérifiez les fichiers dans le dossier data/. Détail : " + erreur.message;
    }
    console.error(erreur);
});

setTimeout(() => map.invalidateSize(), 300);
