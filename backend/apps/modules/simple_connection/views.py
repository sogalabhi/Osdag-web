"""
Simple Connection ViewSet - routes to sub-module services via slug.
Mirrors shear_connection pattern (design + options endpoints).
"""
import logging
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.core import catalog
from apps.core.models import CustomMaterials
from apps.core.utils.module_helpers import (
    trigger_async_design,
    trigger_async_report
)
from osdag_core.Common import (
    KEY_DISP_BUTTJOINTBOLTED, KEY_DISP_BUTTJOINTWELDED,
    KEY_DISP_LAPJOINTBOLTED, KEY_DISP_LAPJOINTWELDED,
)
from .registry import SimpleConnectionRegistry
from apps.core.utils.api_errors import error_response, internal_error_response
from apps.modules.options import plate_thicknesses, property_classes

logger = logging.getLogger(__name__)


# Mapping from simple-connection slug to module_id used by CreateDesignReport
SIMPLE_CONNECTION_REPORT_MODULE_ID_MAP = {
    "butt-joint-bolted": KEY_DISP_BUTTJOINTBOLTED,
    "butt-joint-welded": KEY_DISP_BUTTJOINTWELDED,
    "lap-joint-bolted": KEY_DISP_LAPJOINTBOLTED,
    "lap-joint-welded": KEY_DISP_LAPJOINTWELDED,
}

# design accepts any registry-resolvable slug unless restricted — reuse the
# same allowlist options() already serves data for.
SIMPLE_CONNECTION_ALLOWED_SLUGS = frozenset(SIMPLE_CONNECTION_REPORT_MODULE_ID_MAP.keys())


class SimpleConnectionViewSet(viewsets.ViewSet):
    permission_classes = [AllowAny]

    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/design')
    def design(self, request, submodule_slug=None):
        """
        POST /api/modules/simple-connection/{slug}/design/
        Asynchronously runs calculation task.
        """
        ServiceClass = SimpleConnectionRegistry.get_service_by_slug_or_404(submodule_slug, SIMPLE_CONNECTION_ALLOWED_SLUGS)
        return trigger_async_design('simple-connection', submodule_slug, ServiceClass, request)

    @action(detail=False, methods=['get'], url_path='(?P<submodule_slug>[^/.]+)/options')
    def options(self, request, submodule_slug=None):
        """
        GET /api/modules/simple-connection/{slug}/options/
        Provides dropdown/options data for simple connections.
        """
        slug = submodule_slug

        def material_list():
            mats = catalog.rows("Material")
            if hasattr(request, "user") and request.user.is_authenticated:
                mats += list(CustomMaterials.objects.filter(user=request.user).values())
            mats.append({"id": -1, "Grade": "Custom"})
            return mats

        def bolt_diameters():
            return catalog.bolt_diameters()

        cover_plate_list = ['Single-Cover', 'Double-Cover']
        weld_size_list = ['4', '5', '6', '8', '10', '12']

        try:
            if slug in ('butt-joint-bolted', 'lap-joint-bolted'):
                data = {
                    'materialList': material_list(),
                    'thicknessList': plate_thicknesses(),
                    'coverPlateList': cover_plate_list,
                    'boltDiameterList': bolt_diameters(),
                    'propertyClassList': property_classes(),
                }
                return Response(data, status=status.HTTP_200_OK)

            if slug in ('butt-joint-welded', 'lap-joint-welded'):
                data = {
                    'materialList': material_list(),
                    'thicknessList': plate_thicknesses(),
                    'coverPlateList': cover_plate_list,
                    'weldSizeList': weld_size_list,
                }
                return Response(data, status=status.HTTP_200_OK)

            return error_response('submodule_not_found', f'Sub-module {slug} not found', 404)
        except Exception:
            return internal_error_response("Options for the simple connection module")
    
    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/report/generate-initial')
    def report_generate_initial(self, request, submodule_slug=None):
        """
        POST /api/modules/simple-connection/{submodule_slug}/report/generate-initial/
        Asynchronously runs LaTeX report generation task.
        """
        return trigger_async_report('simple-connection', submodule_slug, SIMPLE_CONNECTION_REPORT_MODULE_ID_MAP, request)
