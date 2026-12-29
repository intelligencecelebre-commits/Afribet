export type Fixture={id:string,league:string,time:string,home:string,away:string,odds:{home:number,draw:number,away:number}};
export const fixtures:Fixture[]=[
{id:"tg1",league:"Championnat du Togo",time:"Aujourd’hui · 16:00",home:"ASCK",away:"ASKO",odds:{home:2.15,draw:2.95,away:3.10}},
{id:"epl1",league:"Premier League",time:"Aujourd’hui · 18:30",home:"Arsenal",away:"Chelsea",odds:{home:1.82,draw:3.60,away:4.20}},
{id:"lal1",league:"La Liga",time:"Aujourd’hui · 20:00",home:"Real Madrid",away:"Sevilla",odds:{home:1.55,draw:4.10,away:5.70}},
{id:"tg2",league:"Championnat du Togo",time:"Demain · 15:00",home:"Gbohloe-Su",away:"Dyto",odds:{home:2.40,draw:2.80,away:2.75}},
{id:"ita1",league:"Serie A",time:"Demain · 19:45",home:"Inter",away:"Napoli",odds:{home:2.05,draw:3.20,away:3.40}}];