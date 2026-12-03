# Rotas do Transporte | MVV

Protótipo web para cadastrar motoristas, passageiros, rotas e paradas. O mapa usa OpenStreetMap e Leaflet. O editor aceita coordenadas, desenho manual e trilhas GPX, com links de navegação por parada para Google Maps e Waze.

## Executar localmente

```sh
python3 -m http.server 8000 --directory dist
```

Abra [http://localhost:8000](http://localhost:8000). O mapa de ruas precisa de conexão à internet. O protótipo armazena os cadastros no navegador e inclui dados de demonstração.
