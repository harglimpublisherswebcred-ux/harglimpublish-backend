const customerItemFields = ['_id', 'book', 'quantity', 'price', 'format', 'author'];

const serializeOrderForActor = (order, actor) => {
  const data = typeof order.toObject === 'function' ? order.toObject() : { ...order };
  delete data.checkoutKey;
  delete data.checkoutHash;
  if (actor.role !== 'admin' && Array.isArray(data.items)) {
    data.items = data.items.map(item => Object.fromEntries(
      customerItemFields.filter(field => item[field] !== undefined).map(field => [field, item[field]])
    ));
  }
  return data;
};

module.exports = { serializeOrderForActor };
