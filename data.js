const MARKET_SNAPSHOT = {
  as_of: "2026-11-27T22:15:20Z",
  currency: "USD",
  benchmark: "SPY",
  provenance: {
    prices: "Observed market-data feed snapshot; latest trade 27 Nov 2026.",
    betas: "Illustrative model estimates for demonstration.",
    correlations: "Illustrative 90-day estimates generated from sector relationships for demonstration.",
    warning: "Not a live feed and not investment advice."
  },
  risk_free_rate: 0.04,
  benchmark_metrics: { expected_return: 0.094, volatility: 0.158, beta: 1 },
  benchmark_sector_weights: {
    "Information Technology": 0.29, "Communication Services": 0.09, "Consumer Discretionary": 0.10,
    "Financials": 0.13, "Health Care": 0.10, "Energy": 0.04, "Consumer Staples": 0.06,
    "Industrials": 0.08, "Utilities": 0.03, "Materials": 0.03, "Broad Market ETF": 0.05
  },
  securities: [
    ["AAPL",358.54,"Information Technology",1.18,0.105,0.265,22683910,[0.7,-0.2,0.4,0.8,-0.5,0.3]],
    ["MSFT",492.85,"Information Technology",1.06,0.110,0.235,12489428,[0.8,-0.3,0.5,0.9,-0.3,0.2]],
    ["NVDA",150.49,"Information Technology",1.66,0.155,0.410,185759642,[1.0,-0.8,0.9,0.7,-1.0,0.5]],
    ["AVGO",312.34,"Information Technology",1.22,0.132,0.310,17091993,[0.9,-0.5,0.8,0.7,-0.7,0.3]],
    ["GOOGL",274.96,"Communication Services",1.04,0.112,0.255,22623042,[0.7,-0.1,0.5,0.8,-0.3,0.2]],
    ["META",628.96,"Communication Services",1.17,0.125,0.300,11143475,[0.8,-0.3,0.8,0.7,-0.5,0.2]],
    ["NFLX",60.93,"Communication Services",1.31,0.128,0.345,21680653,[0.9,-0.6,0.8,0.5,-0.7,0.3]],
    ["AMZN",254.12,"Consumer Discretionary",1.25,0.124,0.290,27263136,[0.8,-0.5,0.6,0.6,-0.5,0.3]],
    ["HD",362.15,"Consumer Discretionary",1.02,0.096,0.245,3194630,[0.2,0.3,0.0,0.6,0.1,0.1]],
    ["JPM",322.96,"Financials",1.08,0.099,0.230,3540173,[-0.1,0.7,0.4,0.7,0.0,0.1]],
    ["V",429.56,"Financials",0.93,0.103,0.205,3689515,[0.4,-0.1,0.3,0.9,0.3,0.1]],
    ["UNH",351.41,"Health Care",0.72,0.086,0.240,3054083,[-0.1,0.3,-0.2,0.7,0.5,0.1]],
    ["JNJ",275.51,"Health Care",0.52,0.074,0.175,3270968,[-0.4,0.5,-0.3,0.8,0.9,-0.1]],
    ["LLY",1392.38,"Health Care",0.69,0.118,0.290,1761351,[0.7,-0.5,0.7,0.8,0.2,0.1]],
    ["XOM",160.18,"Energy",0.88,0.084,0.235,8469407,[-0.4,0.8,0.1,0.5,0.2,0.1]],
    ["CVX",212.45,"Energy",0.81,0.079,0.220,4599838,[-0.4,0.8,-0.1,0.6,0.3,0.1]],
    ["PG",172.86,"Consumer Staples",0.44,0.068,0.155,4865304,[-0.3,0.4,-0.2,0.9,1.0,-0.1]],
    ["KO",97.40,"Consumer Staples",0.48,0.066,0.150,9315122,[-0.3,0.5,0.0,0.8,0.9,-0.1]],
    ["COST",1097.81,"Consumer Staples",0.76,0.092,0.205,1366997,[0.3,-0.4,0.5,0.9,0.5,0.0]],
    ["WMT",133.13,"Consumer Staples",0.55,0.081,0.170,10879722,[0.1,-0.1,0.4,0.8,0.8,0.0]],
    ["CAT",561.74,"Industrials",1.14,0.094,0.245,2015602,[-0.2,0.7,0.5,0.6,-0.1,0.2]],
    ["GE",323.94,"Industrials",1.17,0.103,0.270,1587835,[0.2,0.3,0.8,0.6,-0.2,0.2]],
    ["NEE",84.95,"Utilities",0.49,0.077,0.210,4234566,[-0.1,0.2,-0.2,0.6,0.8,-0.1]],
    ["LIN",532.61,"Materials",0.87,0.088,0.190,1632044,[0.0,0.2,0.1,0.9,0.5,0.0]],
    ["SPY",728.32,"Broad Market ETF",1.00,0.094,0.158,40442229,[0.2,0.1,0.2,0.5,0.3,0.0]]
  ].map(([ticker,price,sector,beta,expected_return,volatility,avg_daily_volume,factors])=>({ticker,price,sector,beta,expected_return,volatility,avg_daily_volume,factors})),
  correlation_model: { same_security:1, same_sector:0.64, broad_market:0.78, cross_sector:0.38, low_beta_cross_sector:0.28 }
};

const INITIAL_WEIGHTS = {
  AAPL:.09,MSFT:.085,NVDA:.075,AVGO:.035,GOOGL:.05,META:.04,NFLX:.015,AMZN:.055,HD:.03,JPM:.05,V:.04,
  UNH:.03,JNJ:.03,LLY:.04,XOM:.03,CVX:.025,PG:.03,KO:.02,COST:.03,WMT:.03,CAT:.03,GE:.025,NEE:.02,LIN:.02,SPY:.075
};

const DEMO_PORTFOLIO = {
  portfolio_id:"NS-DEMO-25", account_type:"Taxable", base_currency:"USD", as_of:"2026-11-27", benchmark:"SPY",
  portfolio_value_usd:1000000,
  assumptions:{ holdings:"Synthetic recruiter-demo portfolio", tax_lot_method:"FIFO", fractional_shares:false },
  positions: MARKET_SNAPSHOT.securities.map((security,index)=>{
    const market_value=INITIAL_WEIGHTS[security.ticker]*1000000;
    const shares=Math.round(market_value/security.price);
    const actualValue=shares*security.price;
    const basisMultiplier=0.64+(index%6)*0.075;
    return {
      ticker:security.ticker, shares, market_value_usd:+actualValue.toFixed(2), weight:INITIAL_WEIGHTS[security.ticker], sector:security.sector,
      tax_lots:[{lot_id:`${security.ticker}-2024-A`,acquired:"2024-03-15",shares:Math.ceil(shares*.55),cost_basis_per_share:+(security.price*basisMultiplier).toFixed(2)},
        {lot_id:`${security.ticker}-2025-B`,acquired:"2025-08-21",shares:Math.floor(shares*.45),cost_basis_per_share:+(security.price*(basisMultiplier+.12)).toFixed(2)}]
    };
  })
};

function correlationBetween(a,b){
  if(a.ticker===b.ticker)return 1;
  if(a.ticker==="SPY"||b.ticker==="SPY")return MARKET_SNAPSHOT.correlation_model.broad_market;
  if(a.sector===b.sector)return MARKET_SNAPSHOT.correlation_model.same_sector;
  if(a.beta<.7&&b.beta<.7)return MARKET_SNAPSHOT.correlation_model.low_beta_cross_sector;
  return MARKET_SNAPSHOT.correlation_model.cross_sector;
}

function marketDataForExport(){
  const correlations={};
  MARKET_SNAPSHOT.securities.forEach(a=>{
    correlations[a.ticker]={};
    MARKET_SNAPSHOT.securities.forEach(b=>correlations[a.ticker][b.ticker]=correlationBetween(a,b));
  });
  return {...MARKET_SNAPSHOT, correlations_90_day:correlations};
}
