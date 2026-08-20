from flask import Flask, render_template, request, jsonify
import requests
import math
import time

app = Flask(__name__)

NOMINATIM_URL = "https://nominatim.openstreetmap.org/search"

HEADERS = {
    "User-Agent": "NatureDiscovery/1.0"
}


# =========================================================
# HOME
# =========================================================

@app.route("/")
def home():
    return render_template("index.html")


# =========================================================
# RECEIVE CURRENT LOCATION
# =========================================================

@app.route("/location", methods=["POST"])
def location():

    data = request.get_json(silent=True) or {}

    latitude = data.get("latitude")
    longitude = data.get("longitude")

    if latitude is None or longitude is None:
        return jsonify({
            "success": False,
            "message": "Location coordinates missing."
        }), 400

    return jsonify({
        "success": True,
        "message": "Location received successfully.",
        "latitude": latitude,
        "longitude": longitude
    })


# =========================================================
# GEOCODE LOCATION
# =========================================================

@app.route("/geocode", methods=["POST"])
def geocode():

    data = request.get_json(silent=True) or {}

    location_name = str(
        data.get("location", "")
    ).strip()

    if not location_name:
        return jsonify({
            "success": False,
            "message": "Please enter a location."
        }), 400

    params = {
        "q": location_name,
        "format": "json",
        "limit": 1,
        "addressdetails": 1
    }

    try:

        response = requests.get(
            NOMINATIM_URL,
            params=params,
            headers=HEADERS,
            timeout=10
        )

        response.raise_for_status()

        results = response.json()

        if not results:

            return jsonify({
                "success": False,
                "message": "Location not found."
            })

        result = results[0]

        return jsonify({
            "success": True,
            "latitude": float(result["lat"]),
            "longitude": float(result["lon"]),
            "name": result.get(
                "display_name",
                location_name
            )
        })

    except requests.RequestException as error:

        print("Geocoding error:", error)

        return jsonify({
            "success": False,
            "message":
                "Location search service is temporarily unavailable."
        }), 500


# =========================================================
# LOCATION SUGGESTIONS
# =========================================================

@app.route("/suggest", methods=["GET"])
def suggest():

    query = request.args.get(
        "q",
        ""
    ).strip()

    if len(query) < 2:

        return jsonify({
            "success": True,
            "suggestions": []
        })

    params = {
        "q": query,
        "format": "json",
        "addressdetails": 1,
        "limit": 6
    }

    try:

        response = requests.get(
            NOMINATIM_URL,
            params=params,
            headers=HEADERS,
            timeout=10
        )

        response.raise_for_status()

        results = response.json()

        suggestions = []

        for result in results:

            suggestions.append({

                "name": result.get(
                    "name",
                    "Location"
                ),

                "display_name": result.get(
                    "display_name",
                    ""
                ),

                "latitude": float(
                    result["lat"]
                ),

                "longitude": float(
                    result["lon"]
                )

            })

        return jsonify({
            "success": True,
            "suggestions": suggestions
        })

    except requests.RequestException as error:

        print("Suggestion error:", error)

        return jsonify({
            "success": False,
            "suggestions": []
        })


# =========================================================
# DISTANCE CALCULATION
# =========================================================

def calculate_distance(
    lat1,
    lon1,
    lat2,
    lon2
):

    earth_radius = 6371

    lat1 = math.radians(lat1)
    lat2 = math.radians(lat2)

    delta_lat = math.radians(
        lat2 - lat1
    )

    delta_lon = math.radians(
        lon2 - lon1
    )

    a = (
        math.sin(delta_lat / 2) ** 2
        +
        math.cos(lat1)
        *
        math.cos(lat2)
        *
        math.sin(delta_lon / 2) ** 2
    )

    c = 2 * math.atan2(
        math.sqrt(a),
        math.sqrt(1 - a)
    )

    return earth_radius * c


# =========================================================
# CATEGORY DETECTION
# =========================================================

def detect_category(result):

    osm_class = str(
        result.get("class", "")
    ).lower()

    osm_type = str(
        result.get("type", "")
    ).lower()

    name = str(
        result.get("name", "")
    ).lower()

    display_name = str(
        result.get("display_name", "")
    ).lower()

    text = f"{name} {display_name}"

    # Waterfall
    if (
        osm_type == "waterfall"
        or "waterfall" in text
    ):
        return "Waterfall"

    # Lake / water
    if (
        osm_type in [
            "lake",
            "water"
        ]
        or osm_class == "natural"
        and osm_type in [
            "water",
            "lake"
        ]
        or "lake" in text
    ):
        return "Lake / Water Body"

    # Viewpoint
    if (
        osm_type == "viewpoint"
        or "viewpoint" in text
    ):
        return "Viewpoint"

    # Forest
    if (
        osm_type in [
            "forest",
            "wood"
        ]
        or "forest" in text
        or "woodland" in text
    ):
        return "Forest / Woodland"

    # Parks / gardens
    if (
        osm_class == "leisure"
        or osm_type in [
            "park",
            "garden",
            "nature_reserve"
        ]
        or "park" in text
        or "garden" in text
    ):
        return "Park"

    return "Nature Place"


# =========================================================
# CREATE VIEWBOX
# =========================================================

def create_viewbox(
    latitude,
    longitude,
    radius_km
):

    # Approximate conversion:
    # 1 degree latitude ≈ 111 km

    lat_delta = radius_km / 111.0

    # Longitude degree size depends on latitude.
    cos_lat = math.cos(
        math.radians(latitude)
    )

    if abs(cos_lat) < 0.01:
        cos_lat = 0.01

    lon_delta = radius_km / (
        111.0 * abs(cos_lat)
    )

    min_lon = longitude - lon_delta
    min_lat = latitude - lat_delta

    max_lon = longitude + lon_delta
    max_lat = latitude + lat_delta

    # Nominatim format:
    # left,top,right,bottom
    return (
        f"{min_lon},"
        f"{max_lat},"
        f"{max_lon},"
        f"{min_lat}"
    )


# =========================================================
# SEARCH ONE CATEGORY
# =========================================================

def search_nominatim_category(
    latitude,
    longitude,
    radius_km,
    category
):

    viewbox = create_viewbox(
        latitude,
        longitude,
        radius_km
    )

    # Nominatim special phrases / search terms.
    queries = {

        "park": [
            "[park]"
        ],

        "garden": [
            "[garden]"
        ],

        "nature": [
            "[nature_reserve]",
            "nature reserve"
        ],

        "water": [
            "[lake]",
            "lake"
        ],

        "forest": [
            "[forest]",
            "forest"
        ],

        "waterfall": [
            "[waterfall]",
            "waterfall"
        ],

        "viewpoint": [
            "[viewpoint]",
            "viewpoint"
        ]

    }

    search_terms = queries.get(
        category,
        [category]
    )

    results = []

    for query in search_terms:

        params = {

            "q": query,

            "format": "json",

            "limit": 8,

            "addressdetails": 1,

            "viewbox": viewbox,

            "bounded": 1,

            "layer": "poi,natural"

        }

        try:

            print(
                f"Nominatim search: "
                f"{query}"
            )

            response = requests.get(
                NOMINATIM_URL,
                params=params,
                headers=HEADERS,
                timeout=7
            )

            response.raise_for_status()

            data = response.json()

            results.extend(data)

        except requests.RequestException as error:

            print(
                f"Nominatim category failed "
                f"({query}):",
                error
            )

        # Respect public Nominatim rate limit.
        time.sleep(1.05)

    return results


# =========================================================
# SEARCH NEARBY PLACES
# =========================================================

@app.route("/search", methods=["POST"])
def search():

    data = request.get_json(
        silent=True
    ) or {}

    try:

        latitude = float(
            data.get("latitude")
        )

        longitude = float(
            data.get("longitude")
        )

        radius = int(
            data.get(
                "radius",
                10
            )
        )

    except (
        TypeError,
        ValueError
    ):

        return jsonify({
            "success": False,
            "message":
                "Invalid location or radius."
        }), 400

    if radius not in [
        5,
        10,
        20,
        50
    ]:

        radius = 10

    print(
        f"Searching nature places near "
        f"{latitude}, {longitude} "
        f"within {radius} km"
    )

    # =====================================================
    # Search categories
    # =====================================================

    categories = [
        "park",
        "garden",
        "nature",
        "water",
        "forest",
        "waterfall",
        "viewpoint"
    ]

    all_results = []

    for category in categories:

        category_results = (
            search_nominatim_category(
                latitude,
                longitude,
                radius,
                category
            )
        )

        all_results.extend(
            category_results
        )

    # =====================================================
    # Convert results
    # =====================================================

    places = []

    seen_ids = set()
    seen_names = set()

    for result in all_results:

        name = result.get(
            "name"
        )

        if not name:

            name = result.get(
                "display_name",
                ""
            ).split(",")[0]

        if not name:
            continue

        # Remove duplicate OSM objects.

        osm_type = result.get(
            "osm_type",
            ""
        )

        osm_id = result.get(
            "osm_id",
            ""
        )

        unique_id = (
            f"{osm_type}-{osm_id}"
        )

        if unique_id in seen_ids:
            continue

        seen_ids.add(
            unique_id
        )

        # Remove duplicate names.

        name_key = (
            name
            .lower()
            .strip()
        )

        if name_key in seen_names:
            continue

        seen_names.add(
            name_key
        )

        # Coordinates.

        try:

            place_lat = float(
                result["lat"]
            )

            place_lon = float(
                result["lon"]
            )

        except (
            KeyError,
            TypeError,
            ValueError
        ):

            continue

        # Calculate distance.

        distance = calculate_distance(
            latitude,
            longitude,
            place_lat,
            place_lon
        )

        # Make sure result is inside radius.

        if distance > radius:
            continue

        category = detect_category(
            result
        )

        places.append({

            "name": name,

            "latitude": place_lat,

            "longitude": place_lon,

            "category": category,

            "distance": round(
                distance,
                2
            )

        })

    # =====================================================
    # Sort nearest first
    # =====================================================

    places.sort(
        key=lambda place:
        place["distance"]
    )

    # Limit results.

    places = places[:50]

    print(
        f"Search completed: "
        f"{len(places)} places found"
    )

    return jsonify({

        "success": True,

        "count": len(places),

        "places": places

    })


# =========================================================
# RUN APPLICATION
# =========================================================

if __name__ == "__main__":

    app.run(
        host="0.0.0.0",
        port=5000,
        debug=False
    )
