const crypto = require('crypto');
const { URL } = require('url');

const providerUrlBuilders = {
  indiapost: (trackingNumber) => `https://www.indiapost.gov.in/_layouts/15/dptcp.gear/tracking.aspx?articleno=${encodeURIComponent(trackingNumber)}`,
  india_post: (trackingNumber) => `https://www.indiapost.gov.in/_layouts/15/dptcp.gear/tracking.aspx?articleno=${encodeURIComponent(trackingNumber)}`,
  delhivery: (trackingNumber) => `https://www.delhivery.com/track/package/${encodeURIComponent(trackingNumber)}`,
  bluedart: (trackingNumber) => `https://www.bluedart.com/tracking?trackFor=0&trackNo=${encodeURIComponent(trackingNumber)}`,
  blue_dart: (trackingNumber) => `https://www.bluedart.com/tracking?trackFor=0&trackNo=${encodeURIComponent(trackingNumber)}`,
  dtdc: (trackingNumber) => `https://www.dtdc.in/tracking/tracking_results.asp?Ttype=awb_no&strCnno=${encodeURIComponent(trackingNumber)}`,
  ekart: (trackingNumber) => `https://ekartlogistics.com/shipmenttrack/${encodeURIComponent(trackingNumber)}`
};

const normalizeProviderKey = (value = '') => String(value).trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');

class ManualCourierAdapter {
  constructor({ provider = 'manual' } = {}) {
    this.provider = provider;
  }

  async assign(shipment, options = {}) {
    const trackingNumber = options.trackingNumber ?? `MAN-${crypto.randomUUID().split('-')[0].toUpperCase()}`;
    const serviceName = options.serviceName ?? options.courierName ?? 'Manual Courier';
    const invalid = (message) => Object.assign(new Error(message), { statusCode: 400, code: 'SHIPMENT_COURIER_INVALID' });
    if (typeof trackingNumber !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(trackingNumber)) throw invalid('Invalid courier tracking ID');
    if (typeof serviceName !== 'string' || !serviceName.trim() || serviceName.length > 100) throw invalid('Invalid courier name');
    if (options.trackingUrl) {
      try {
        const url = new URL(options.trackingUrl);
        if (typeof options.trackingUrl !== 'string' || options.trackingUrl.length > 2048
          || url.protocol !== 'https:' || url.username || url.password) throw invalid('Invalid tracking link');
      } catch {
        throw invalid('Tracking link must be an HTTPS URL without credentials');
      }
    }
    if (options.estimatedDelivery && !Number.isFinite(Date.parse(options.estimatedDelivery))) throw invalid('Invalid estimated delivery date');
    const providerKey = normalizeProviderKey(serviceName || options.provider);
    const buildTrackingUrl = providerUrlBuilders[providerKey];
    return {
      provider: this.provider,
      serviceName: serviceName.trim(),
      trackingNumber,
      trackingUrl: options.trackingUrl || (buildTrackingUrl ? buildTrackingUrl(trackingNumber) : `/track/${trackingNumber}`),
      estimatedDelivery: options.estimatedDelivery,
      description: 'Manual courier assigned'
    };
  }
}

module.exports = new ManualCourierAdapter();
module.exports.ManualCourierAdapter = ManualCourierAdapter;
