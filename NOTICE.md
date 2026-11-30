# Third-party notices

## FAOSTAT statistics

FAO. 2025. FAOSTAT Detailed Trade Matrix. Accessed 29 November 2026. CC BY 4.0. [Dataset catalogue](https://data.fao.org/catalog/dataset/955a7b61-ce56-4a04-adf5-61a3012eec84)

FAO. 2026. FAOSTAT Crops and livestock products, Trade. Accessed 29 November 2026. CC BY 4.0 under FAO's corporate statistical database terms. [Database domain](https://www.fao.org/faostat/en/#data/TCL)

FAO. 2026. FAOSTAT Food Balances (2010–). Accessed 29 November 2026. CC BY 4.0. [Dataset catalogue](https://data.fao.org/catalog/iso/2f264bb6-1238-459a-bf8b-0e2d0a16804a)

The application filters the FAOSTAT releases, maps codes, derives indicators and repackages observations. The original values retain their source units. Attribution, third-party exceptions, and conditions apply. The Detailed Trade Matrix catalogue points to UNSD and Eurostat terms for underlying tariff-line inputs. This project uses FAO-disseminated observations and does not obtain or redistribute those input files. Confirm applicable terms for the intended publication before dispatching Pages. [FAO database terms](https://www.fao.org/contact-us/terms/db-terms-of-use/en/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

## Geographic data

Made with Natural Earth 5.1.2, public domain. The map uses 1:110m Admin 0 countries and supplements absent features from the 1:50m edition. It retains Natural Earth's default de facto boundaries. Names and boundaries imply no position on legal status. [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/) · [Versioned source](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson)

The area code crosswalk is derived from the UN Statistics Division M49 English country list, with the documented numerical code 158 used for the separate FAOSTAT reporting area. The Natural Earth feature identifier for that area is TWN. [UN M49 and FAQ](https://unstats.un.org/unsd/methodology/m49/)

## Software

Runtime projection and paths use D3 Geo (ISC) and its dependencies. The lockfile records the exact software versions. Upstream packages contain their own licence texts. [D3 Geo](https://github.com/d3/d3-geo)

The optional Streamlit dashboard (`streamlit_app/`) uses Streamlit (Apache 2.0) and pandas (BSD 3-Clause), pinned in `streamlit_app/requirements.txt`. Streamlit ships Vega-Lite, Altair (BSD 3-Clause) and Apache ECharts (Apache 2.0), which draw its charts. [Streamlit](https://github.com/streamlit/streamlit) · [pandas](https://github.com/pandas-dev/pandas)
