const { app } = require('@azure/functions');
const sql = require('mssql');

let pool;
async function getPool() {
  if (!pool) pool = await sql.connect(process.env.SQL_CONNECTION_STRING);
  return pool;
}

function fail(ctx, e) {
  ctx.error(e);
  return { status: 500, jsonBody: { error: e.message } };
}

function bind(request, body) {
  request.input('name', sql.NVarChar(80), String(body.name || '').slice(0, 80));
  request.input('category', sql.NVarChar(40), body.category || null);
  request.input('price', sql.Decimal(10, 2), Number(body.price) || 0);
  request.input('qty', sql.Int, parseInt(body.qty, 10) || 0);
}

app.http('product', {
  methods: ['GET', 'POST'],
  authLevel: 'anonymous',
  route: 'Product',
  handler: async (req, ctx) => {
    try {
      const p = await getPool();
      if (req.method === 'GET') {
        const r = await p.request().query(
          'SELECT id, name, category, price, qty FROM dbo.Product ORDER BY id DESC');
        return { jsonBody: { value: r.recordset } };
      }
      const body = await req.json();
      if (!body.name) return { status: 400, jsonBody: { error: 'name required' } };
      const rq = p.request();
      bind(rq, body);
      await rq.query(
        'INSERT INTO dbo.Product (name, category, price, qty) VALUES (@name, @category, @price, @qty)');
      return { status: 201, jsonBody: { ok: true } };
    } catch (e) { return fail(ctx, e); }
  }
});

app.http('productById', {
  methods: ['PATCH', 'DELETE'],
  authLevel: 'anonymous',
  route: 'Product/id/{id}',
  handler: async (req, ctx) => {
    try {
      const p = await getPool();
      const id = parseInt(req.params.id, 10);
      const rq = p.request();
      rq.input('id', sql.Int, id);
      if (req.method === 'DELETE') {
        await rq.query('DELETE FROM dbo.Product WHERE id = @id');
        return { status: 204 };
      }
      const body = await req.json();
      bind(rq, body);
      await rq.query(
        'UPDATE dbo.Product SET name=@name, category=@category, price=@price, qty=@qty WHERE id=@id');
      return { jsonBody: { ok: true } };
    } catch (e) { return fail(ctx, e); }
  }
});
