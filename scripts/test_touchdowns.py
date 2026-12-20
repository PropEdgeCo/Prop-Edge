import unittest
from touchdowns import record, slate, order


class Touchdowns(unittest.TestCase):
    def test_scoring(self):
        stats = dict(carries=1, targets=1, receiving_tds=0, rushing_tds=0, passing_tds=4)
        self.assertEqual(record(stats), (1,0,1,0))
        self.assertIsNone(record(dict(stats,targets=None)))
        self.assertIsNone(record(dict(stats,rushing_tds=2)))

    def test_day_and_role(self):
        date = "2026-12-06"
        fixture = [[date,"A","B",None,None,"20:20"]]
        rows = [(f"2026-12-0{i}","A","B","away",
                 dict(carries=4, targets=3, rushing_tds=1, receiving_tds=1)) for i in range(1,7)]
        pick = slate(date,fixture,{"p":rows})[0]
        self.assertEqual((pick["last"],pick["hits"],pick["n"]),(5,5,5))
        self.assertEqual(pick["recent"],[20,5,15,5])
        self.assertIsNone(pick["red"])
        self.assertEqual(slate(date,fixture,{"p":rows},{}),[])
        self.assertEqual(slate(date,fixture,{"p":rows[:4]}),[])
        self.assertEqual(order([pick,dict(pick,id="x",allowed=[20,10,15,10])],5)[0]["id"],"x")


if __name__ == "__main__":
    unittest.main()
