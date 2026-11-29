import unittest

import sympy as sp

from legacy.solver import InputError, inputs, solve


class SolverTests(unittest.TestCase):
    def run_problem(self, expression, **kwargs):
        return solve({"expression": expression, **kwargs})

    def test_algebraic_parameter_and_domain(self):
        result = self.run_problem("x^2-a", parameters="a=sqrt(2)", domain="x>=0")
        self.assertEqual(result["result"], sp.latex(sp.FiniteSet(sp.root(2, 4))))
        self.assertEqual(len(result["steps"]), 6)

    def test_cancellation_preserves_hole(self):
        result = self.run_problem("(x^2-1)/(x-1)")
        self.assertEqual(result["result"], sp.latex(sp.FiniteSet(-1)))
        self.assertEqual(result["effective_domain"], sp.latex(sp.S.Reals - sp.FiniteSet(1)))
        self.assertTrue(self.run_problem("(x^2-1)/(x-1)", domain="x>=0")["empty"])

    def test_holes_from_nested_divisions_and_negative_powers(self):
        for expr in ["1/(1/x)", "(1/x)^(-1)", "0*(1/x)+x"]:
            self.assertTrue(self.run_problem(expr)["empty"], expr)

    def test_identity_excludes_original_pole(self):
        result = self.run_problem("(x-1)/(x-1)-1")
        self.assertEqual(result["result"], sp.latex(sp.S.Reals - sp.FiniteSet(1)))

    def test_constants_no_roots_and_double_root(self):
        self.assertTrue(self.run_problem("x^2+1")["empty"])
        self.assertTrue(self.run_problem("2")["empty"])
        self.assertEqual(self.run_problem("0")["result"], sp.latex(sp.S.Reals))
        self.assertEqual(self.run_problem("(x-2)^2")["result"], sp.latex(sp.FiniteSet(2)))

    def test_open_closed_empty_domains(self):
        self.assertTrue(self.run_problem("x^2-1", domain="x>-1 and x<1")["empty"])
        self.assertEqual(self.run_problem("x^2-1", domain="x>=-1 and x<=1")["result"], sp.latex(sp.FiniteSet(-1, 1)))
        self.assertTrue(self.run_problem("0", domain="x>2 and x<1")["empty"])

    def test_decimal_is_exact_and_unary_precedence(self):
        x, f, *_ = inputs({"expression": "0.1*x-0.3"})
        self.assertEqual(f, x / 10 - sp.Rational(3, 10))
        self.assertEqual(self.run_problem("-x^2+1")["result"], sp.latex(sp.FiniteSet(-1, 1)))

    def test_parameters_depend_on_preceding_parameters(self):
        result = self.run_problem("t-b", variable="t", parameters="a=sqrt(2)\nb=a+1")
        self.assertEqual(result["result"], sp.latex(sp.FiniteSet(1 + sp.sqrt(2))))

    def test_unsupported_and_malformed_input(self):
        for expr in ["x^3-1", "sqrt(x)", "sqrt(x)^2", "sin(x)", "2x", "x+", "(x+1", "1/0", "x^0.5", "__import__('os')"]:
            with self.subTest(expr=expr), self.assertRaises(InputError):
                self.run_problem(expr)
        for params in ["a=sqrt(-1)", "a=x", "a=2\na=3", "a=b\nb=2"]:
            with self.subTest(params=params), self.assertRaises(InputError):
                self.run_problem("x-a", parameters=params)


if __name__ == "__main__":
    unittest.main()
