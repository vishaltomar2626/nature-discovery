from flask import Flask, render_template, request, jsonify
import requests
import math

app = Flask(__name__)

# =========================================================
# CONFIG
# =========================================================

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
            timeout=8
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
            timeout=8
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

    earth_radius = 6371.0

    lat1_rad = math.radians(lat1)
    lat2_rad = math.radians(lat2)

    delta_lat = math.radians(
        lat2 - lat1
    )

    delta_lon = math.radians(
        lon2 - lon1
    )

    a = (
        math.sin(delta_lat / 2) ** 2
        +
        math.cos(lat1_rad)
        *
        math.cos(lat2_rad)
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

    if (
        osm_type == "waterfall"
        or "waterfall" in text
    ):
        return "Waterfall"

    if (
        osm_type in ["lake", "water"]
        or "lake" in text
        or "reservoir" in text
    ):
        return "Lake / Water Body"

    if (
        osm_type == "viewpoint"
        or "viewpoint" in text
    ):
        return "Viewpoint"

    if (
        osm_type in ["forest", "wood"]
        or "forest" in text
        or "woodland" in text
    ):
        return "Forest / Woodland"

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

    lat_delta = radius_km / 111.0

    cos_lat = math.cos(
        math.radians(latitude)
    )

    if abs(cos_lat) < 0.01:
        cos_lat = 0.01

    lon_delta = radius_km / (
        111.0 * abs(cos_lat)
    )

    min_lon = longitude - lon_delta
    max_lon = longitude + lon_delta
    min_lat = latitude - lat_delta
    max_lat = latitude + lat_delta

    return (
        f"{min_lon},"
        f"{max_lat},"
        f"{max_lon},"
        f"{min_lat}"
    )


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
            data.get("radius", 10)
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
        f"Searching places near "
        f"{latitude}, {longitude}, "
        f"radius={radius}km"
    )

    # =====================================================
    # VIEWBOX
    # =====================================================

    viewbox = create_viewbox(
        latitude,
        longitude,
        radius
    )

    # =====================================================
    # ONE REQUEST ONLY
    # =====================================================
    #
    # We search multiple nature-related words in one
    # Nominatim request. This avoids the Render worker
    # timeout caused by many sequential requests.
    #
    # =====================================================

    search_queries = [
        "park",
        "garden",
        "nature reserve",
        "lake",
        "waterfall",
        "viewpoint",
        "forest"
    ]

    results = []

    try:

        for search_query in search_queries:

            params = {
                "q": search_query,
                "format": "json",
                "limit": 10,
                "addressdetails": 1,
                "viewbox": viewbox,
                "bounded": 1
            }

            print(
                f"Searching category: "
                f"{search_query}"
            )

            response = requests.get(
                NOMINATIM_URL,
                params=params,
                headers=HEADERS,
                timeout=5
            )

            response.raise_for_status()

            category_results = response.json()

            results.extend(
                category_results
            )

            # Stop if enough results found.
            if len(results) >= 40:
                break

    except requests.RequestException as error:

        print(
            "Places search error:",
            error
        )

        return jsonify({
            "success": False,
            "message":
                "Nearby places service is temporarily unavailable. Please try again."
        }), 503

    except Exception as error:

        print(
            "Unexpected search error:",
            error
        )

        return jsonify({
            "success": False,
            "message":
                "Unable to find nearby places."
        }), 500

    # =====================================================
    # PROCESS RESULTS
    # =====================================================

    places = []

    seen_ids = set()
    seen_names = set()

    for result in results:

        name = result.get(
            "name"
        )

        if not name:

            display_name = result.get(
                "display_name",
                ""
            )

            name = display_name.split(
                ","
            )[0].strip()

        if not name:
            continue

        # =================================================
        # UNIQUE OBJECT ID
        # =================================================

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

        # =================================================
        # UNIQUE NAME
        # =================================================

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

        # =================================================
        # COORDINATES
        # =================================================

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

        # =================================================
        # DISTANCE
        # =================================================

        distance = calculate_distance(
            latitude,
            longitude,
            place_lat,
            place_lon
        )

        # Ignore results outside radius.

        if distance > radius:
            continue

        # =================================================
        # CATEGORY
        # =================================================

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
    # SORT BY DISTANCE
    # =====================================================

    places.sort(
        key=lambda place:
        place["distance"]
    )

    # Maximum 50 places.

    places = places[:50]

    print(
        f"Search completed. "
        f"{len(places)} places found."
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
