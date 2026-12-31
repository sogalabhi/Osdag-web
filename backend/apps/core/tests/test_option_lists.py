"""
The property classes and plate thicknesses a module offers are the core's lists
(apps/modules/options.py), for every module that offers them.
"""
from django.test import TestCase

from apps.modules.options import plate_thicknesses, property_classes
from osdag_core.Common import VALUES_GRD_CUSTOMIZED, VALUES_PLATETHK_CUSTOMIZED

# The options each module's form takes from the two core lists, by API slug.
BOLTS_AND_PLATE = ("propertyClassList", "thicknessList")
MODULE_LISTS = {
    "shear-connection/fin-plate": BOLTS_AND_PLATE,
    "shear-connection/cleat-angle": ("propertyClassList",),
    "shear-connection/header-plate": BOLTS_AND_PLATE,
    "shear-connection/seated-angle": BOLTS_AND_PLATE,
    "moment-connection/beam-beam-cover-plate-bolted": BOLTS_AND_PLATE,
    "moment-connection/beam-beam-cover-plate-welded": ("thicknessList",),
    "moment-connection/beam-beam-end-plate": BOLTS_AND_PLATE,
    "moment-connection/beam-column-end-plate": BOLTS_AND_PLATE,
    "moment-connection/column-column-cover-plate-bolted": BOLTS_AND_PLATE,
    "moment-connection/column-column-cover-plate-welded": ("thicknessList",),
    "moment-connection/column-column-end-plate": BOLTS_AND_PLATE,
    "simple-connection/butt-joint-bolted": BOLTS_AND_PLATE,
    "simple-connection/butt-joint-welded": ("thicknessList",),
    "simple-connection/lap-joint-bolted": BOLTS_AND_PLATE,
    "simple-connection/lap-joint-welded": ("thicknessList",),
    "tension-member/bolted": BOLTS_AND_PLATE,
    "tension-member/welded": ("thicknessList",),
    "compression-member/struts_bolted": BOLTS_AND_PLATE,
    "compression-member/struts_welded": ("thicknessList",),
    "base-plate": ("anchorGradeList",),
}

CORE_LISTS = {
    "propertyClassList": VALUES_GRD_CUSTOMIZED,
    "anchorGradeList": VALUES_GRD_CUSTOMIZED,
    "thicknessList": VALUES_PLATETHK_CUSTOMIZED,
}


class OptionListTests(TestCase):
    def test_every_module_offers_the_cores_lists(self):
        for slug, names in MODULE_LISTS.items():
            with self.subTest(module=slug):
                response = self.client.get(f"/api/modules/{slug}/options/")
                self.assertEqual(response.status_code, 200)
                for name in names:
                    self.assertEqual(response.json()[name], CORE_LISTS[name], name)

    def test_a_caller_cannot_change_the_cores_lists(self):
        for make, core in ((property_classes, VALUES_GRD_CUSTOMIZED), (plate_thicknesses, VALUES_PLATETHK_CUSTOMIZED)):
            with self.subTest(list=make.__name__):
                expected = list(core)
                make().append("changed")
                self.assertEqual(core, expected)
