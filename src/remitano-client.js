const axios = require("axios");
const crypto = require("crypto");
const hmacAdapter = require("axios-adapter-hmac");
const qs = require("qs");
const url = require("url");

const END_POINT = "https://api.remitano.com/api/v1";
// Replace these with your actual Remitano API credentials
const API_KEY = process.env.REMITANO_API_KEY || "your_api_key_here";
const API_SECRET = process.env.REMITANO_API_SECRET || "your_api_secret_here";
const API_TOKEN = process.env.REMITANO_API_TOKEN || "your_api_token_here";

function buildCanonicalUrl(request, hash, timestamp) {
  const method = request.method.toUpperCase();
  const contentType = request.headers["Content-Type"];
  const parsedUrl = url.parse(request.url);
  const uri = `${parsedUrl.path}${parsedUrl.hash || ""}`;

  return `${method},${contentType},${hash},${uri},${timestamp}`;
}

function stringifyQuery(query) {
  return qs.stringify(query, { addQueryPrefix: true });
}

const axiosAdapter = hmacAdapter(axios, {
  algorithm: "sha1",
  scheme: {
    sign({ request, schemeConfig, hash, hmac }) {
      const message = request.data || "";
      const timestamp = new Date().toUTCString();
      const hashDigest = crypto
        .createHash("md5")
        .update(message)
        .digest("base64");
      const canonicalUrl = buildCanonicalUrl(request, hashDigest, timestamp);
      const signature = hmac(canonicalUrl, schemeConfig.privateKey);

      request.headers.Date = timestamp;
      request.headers.Authorization = `APIAuth ${schemeConfig.publicKey
        }:${signature}`;
      request.headers["Content-MD5"] = hashDigest;
    }
  },
  schemeConfig: {
    privateKey: API_SECRET,
    publicKey: API_KEY
  },
  signatureEncoding: "base64"
});

const axiosInstance = axios.create({
  adapter: axiosAdapter,
  baseURL: END_POINT,
  headers: {
    // Authorization: `Bearer ${API_TOKEN}`,
    "Content-Type": "application/json"
  }
});

// Public APIs
function exchangeRates() {
  return axiosInstance.get("/rates/exchange");
}

function publicOffers(params = {}) {
  return axiosInstance.get(`/offers${stringifyQuery(params)}`);
}

// Private APIs
function me(params = {}) {
  return axiosInstance.get(`/users/me${stringifyQuery(params)}`);
}

function offers(params = {}) {
  return axiosInstance.get(`/my_offers${stringifyQuery(params)}`);
}

function updateOffer(id, params = {}, data) {
  return axiosInstance.put(`/my_offers/${id}${stringifyQuery(params)}`, {
    usec: new Date().getMilliseconds(),
    ...data
  }).catch((err) => { console.log("UpdateOffer Error" + err) });
}

module.exports = {
  public: {
    exchangeRates,
    offers: publicOffers
  },
  private: {
    me,
    offers,
    updateOffer
  }
};


