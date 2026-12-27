module.exports = {
  middleware(req, res, next) {
    if (req.path === '/middleware') {
      res.send('from middleware');
      return;
    }

    next();
  },
  resolveProductionHash(req) {
    const hash = req.get('x-bundle-hash');

    return hash && /^\w+$/.test(hash) ? hash : null;
  },
};
