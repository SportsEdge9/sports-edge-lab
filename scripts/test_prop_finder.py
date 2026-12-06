import copy, datetime as dt, hashlib, json, pathlib, sys, tempfile, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parent))
from collect_prop_inputs import collect,archive
from publish_prop_machine import publish
from run_prop_finder import validate
class Integration(unittest.TestCase):
    def fixture(self,sport):
        now=dt.datetime.now(dt.timezone.utc); fmt=lambda x:x.isoformat()
        market="rec_yds" if sport=="NFL" else "sog"
        base=dict(league=sport,slate_id="TEST-FIXTURE",synthetic=False,identity_verified=True,as_of=fmt(now-dt.timedelta(minutes=5)),games=[dict(game_id="T1",home="AAA",away="BBB",kickoff=fmt(now+dt.timedelta(hours=2)))],players=[dict(player_id="1",name="Fixture Player",team="AAA",game_id="T1",status="ACTIVE")])
        q=dict(game_id="T1",player_id="1",market=market,line=2.5,book="FD",side="over",odds=-110,quote_time=fmt(now-dt.timedelta(minutes=3)),source="https://example.invalid/fixture",price_verified=True)
        snapshot=dict(league=sport,synthetic=False,captured_at=fmt(now-dt.timedelta(minutes=2)),quotes=[q,dict(q,side="under")])
        return base,snapshot,now
    def test_two_sports(self):
        feed={"schema":"SEL_PROP_MACHINE_PUBLIC_V1","picks":[]}
        for sport in ("NFL","NHL"):
            b,s,n=self.fixture(sport); slate,meta=collect(b,s,n);validate(slate,meta)
            self.assertEqual(len(slate["props"]),1)
            p=dict(player="Fixture Player",team="AAA",game_id="T1",market=s["quotes"][0]["market"],line=2.5,side="over",best_book="FD",best_price=-110,model_p=.6,final_p=.6,projection=3,ev=.1455,tier="WAGER")
            frozen=dict(league=sport,slate_id=b["slate_id"],engine="SEL Prop Machine v1.1",picks=[p])
            frozen["sha256"]=hashlib.sha256(json.dumps(frozen,sort_keys=True,separators=(",",":")).encode()).hexdigest()
            frozen["frozen_at"]=n.isoformat()
            feed=publish(frozen,meta,feed)
        self.assertEqual(len(feed["picks"]),2)
        self.assertTrue(all(p["paper_only"] for p in feed["picks"]))
    def test_stale(self):
        b,s,n=self.fixture("NFL");s["quotes"][0]["quote_time"]=(n-dt.timedelta(hours=3)).isoformat()
        with self.assertRaises(ValueError):collect(b,s,n)
    def test_synthetic(self):
        b,s,n=self.fixture("NHL");s["synthetic"]=True
        with self.assertRaises(ValueError):collect(b,s,n)
    def test_separate_lines(self):
        b,s,n=self.fixture("NHL");s["quotes"].append(dict(s["quotes"][0],line=3.5))
        self.assertEqual(len(collect(b,s,n)[0]["props"]),2)
    def test_archive_idempotent(self):
        b,s,n=self.fixture("NFL")
        with tempfile.TemporaryDirectory() as p:
            self.assertEqual(archive(s,p),archive(s,p));self.assertEqual(len(list(pathlib.Path(p).glob("*.json"))),1)
    def test_unverified(self):
        b,s,n=self.fixture("NFL");s["quotes"][0]["price_verified"]=False
        with self.assertRaises(ValueError):collect(b,s,n)
if __name__=="__main__":unittest.main()
