const crypto = require('crypto');
const axios = require('axios');

const REMITANO_BASE_URL = 'https://api.remitano.com/api/v1';
const REMITANO_SECRET_KEY = process.env.REMITANO_API_SECRET || "your_api_secret_here";
const REMITANO_ACCESS_KEY = process.env.REMITANO_API_KEY || "your_api_key_here";

const computeHmac = (secret, method = 'sha256', data) => {
  const hmac = crypto.createHmac(method, secret);
  hmac.update(typeof data === 'string' ? data : JSON.stringify(data));
  return Buffer.from(hmac.digest()).toString('base64');
}

const computeMD5 = (data) => {
  const md5 = crypto.createHash('md5');
  md5.update(typeof data === 'string' ? data : JSON.stringify(data));
  return Buffer.from(md5.digest()).toString('base64');
}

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

url = 'https://api.remitano.com/api/v1/my_offers?country_code=my&coin_currency=usdt&offer_type=buy';

const remitanoApi = {
  request: async (url, method = "GET", data = "") => {
    const headers = {
      'Content-Type': 'application/json',
      'Content-MD5': computeMD5(data),
      'date': new Date().toUTCString(),
    }
    const requestUrl = `/api/v1/${url}`;
    const requestString = `${method},application/json,${headers["Content-MD5"]},${requestUrl},${headers['date']}`;
    const sig = computeHmac(REMITANO_SECRET_KEY, 'sha1', requestString);

    headers.Authorization = `APIAuth ${REMITANO_ACCESS_KEY}:${sig}`;

    return axios.request({
      baseURL: REMITANO_BASE_URL,
      headers,
      method,
      url,
      data
    });
  }
}

async function main() {

  const getUser = await remitanoApi.request('offers?country_code=my&coin_currency=usdt&offer_type=buy&per_page=25');
  console.log(getUser);
}
main();