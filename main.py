import os
from contextlib import asynccontextmanager
from datetime import date, timedelta
from random import Random
from uuid import UUID
from typing import Literal

import psycopg
from psycopg.rows import dict_row
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field


def db():
    return psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row,
                           options="-c timezone=America/Lima")


def setup():
    with db() as conn:
        conn.execute("""
        CREATE TABLE IF NOT EXISTS products (
          sku text PRIMARY KEY, name text UNIQUE NOT NULL, category text NOT NULL,
          price numeric(10,2) NOT NULL CHECK(price>0),
          stock int NOT NULL CHECK(stock>=0), minimum int NOT NULL CHECK(minimum>0));
        CREATE TABLE IF NOT EXISTS movements (
          id serial PRIMARY KEY, request_id uuid UNIQUE,
          sku text REFERENCES products NOT NULL, delta int NOT NULL CHECK(delta<>0),
          created timestamptz NOT NULL DEFAULT now());
        CREATE INDEX IF NOT EXISTS by_date ON movements(created);
        """)
        if conn.execute("SELECT 1 FROM products LIMIT 1").fetchone():
            return
        rng = Random(71)
        names = {
            "Embalaje": ["Film stretch 20 pulgadas","Cinta de embalaje","Papel kraft","Burbuja protectora","Caja corrugada","Bolsa de seguridad","Precinto plástico","Sobre acolchado"],
            "Protección": ["Guantes de nitrilo","Mascarillas","Lentes de seguridad","Chaleco reflectante","Casco industrial","Protector auditivo","Botas de seguridad","Arnés de seguridad"],
            "Limpieza": ["Alcohol 70 %","Detergente industrial","Desinfectante","Jabón líquido","Papel toalla","Paño de microfibra","Limpiador multiuso","Bolsas de basura"]}
        rows=[]
        for j,(category,items) in enumerate(names.items()):
            for k,name in enumerate(items):
                i=j*8+k
                stock=[0,18,23,0,12,47,32][i] if i<7 else rng.randint(165,680)
                rows.append((category[:3].upper()+"-"+str(101+i),name,category,
                             rng.randint(400,3500)/100,stock,rng.randint(55,125)))
        # Plan backwards from the current balances so every historical balance is nonnegative.
        history=[]
        balance=[r[4] for r in rows]
        today=conn.execute("SELECT current_date d").fetchone()["d"]
        for day in range(90):
            for sign in [-1,1]:
                for _ in range(rng.randint(2,6)):
                    i=rng.randrange(len(rows))
                    delta=sign*rng.randint(10,90)
                    if balance[i]>=delta:
                        history.append((rows[i][0],delta,today-timedelta(days=day)))
                        balance[i]-=delta
        with conn.cursor() as cur:
            cur.executemany("INSERT INTO products VALUES (%s,%s,%s,%s,%s,%s)",rows)
            cur.executemany("INSERT INTO movements(sku,delta,created) VALUES (%s,%s,%s)",reversed(history))


@asynccontextmanager
async def lifespan(app):
    setup()
    yield


app=FastAPI(title="ONKA Inventario",lifespan=lifespan)


@app.get("/api/report")
def report(days:int=30):
    if days not in (7,30,90):
        raise HTTPException(422,"Periodo inválido")
    with db() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY")
        products=conn.execute("""
        SELECT p.*,price*stock AS value,
          CASE WHEN stock=0 THEN 'Agotado' WHEN stock<=minimum THEN 'Stock bajo' ELSE 'Óptimo' END AS state,
          CASE WHEN stock<=minimum THEN minimum*2-stock ELSE 0 END AS buy
        FROM products p ORDER BY stock::numeric/minimum,name""").fetchall()
        series=conn.execute("""
        SELECT current_date-i AS day,
          coalesce(sum(delta) FILTER(WHERE delta>0),0) AS incoming,
          coalesce(-sum(delta) FILTER(WHERE delta<0),0) AS outgoing
        FROM generate_series(0,%s::int-1) i LEFT JOIN movements
        ON created>=current_date-i AND created<current_date-i+1
        GROUP BY i ORDER BY i DESC""",(days,)).fetchall()
        moves=conn.execute("""SELECT m.id, m.sku,p.name,m.delta,m.created
          FROM movements m JOIN products p USING(sku)
          WHERE created>=current_date-(%s::int-1) ORDER BY created DESC,id DESC""",(days,)).fetchall()
        return dict(products=products,series=series,moves=moves)


class Movement(BaseModel):
    sku:str=Field(min_length=1,max_length=32)
    kind:Literal["Entrada","Salida"]
    units:int=Field(strict=True,ge=1,le=1000000)
    request_id:UUID


@app.post("/api/movements")
def record(body:Movement):
    delta=body.units if body.kind=="Entrada" else -body.units
    with db() as conn:
        row=conn.execute("SELECT stock FROM products WHERE sku=%s FOR UPDATE",(body.sku,)).fetchone()
        if not row:
            raise HTTPException(404,"Producto inexistente")
        saved=conn.execute("""INSERT INTO movements(request_id,sku,delta) VALUES (%s,%s,%s)
        ON CONFLICT(request_id) DO NOTHING RETURNING id""",(body.request_id,body.sku,delta)).fetchone()
        if not saved:
            prev=conn.execute("SELECT sku,delta FROM movements WHERE request_id=%s",(body.request_id,)).fetchone()
            if prev!=dict(sku=body.sku,delta=delta):
                raise HTTPException(409,"Solicitud ya utilizada")
            return row
        if row["stock"]+delta<0:
            raise HTTPException(409,"Stock insuficiente. Disponible: "+str(row["stock"]))
        return conn.execute("UPDATE products SET stock=stock+%s WHERE sku=%s RETURNING stock",(delta,body.sku)).fetchone()


app.mount("/",StaticFiles(directory="dist",html=True))
