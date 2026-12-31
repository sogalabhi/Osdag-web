"""
The option lists the modules share, as the core defines them. Each call returns a new list, so
no request can alter the core's own.
"""
from osdag_core.Common import VALUES_GRD_CUSTOMIZED, VALUES_PLATETHK_CUSTOMIZED


def property_classes():
    return list(VALUES_GRD_CUSTOMIZED)


def plate_thicknesses():
    return list(VALUES_PLATETHK_CUSTOMIZED)
