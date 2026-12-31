"""
Tension Member ViewSet - Routes to sub-module services
Uses URL slug (not POST body) to find the correct service
Handles guest mode and optional project_id saving
"""
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny
from osdag_core.Common import KEY_DISP_TENSION_BOLTED, KEY_DISP_TENSION_WELDED, VALUES_SEC_PROFILE_2
from .registry import TensionMemberRegistry
from apps.core.utils.module_helpers import (
    trigger_async_design,
    trigger_async_report
)
from apps.core import catalog
from apps.core.models import CustomMaterials
from apps.sections.options_merge import merge_user_sections_into_options
from apps.core.utils.api_errors import error_response, internal_error_response
from apps.modules.options import plate_thicknesses, property_classes


# Mapping from tension-member slug to report module_id
TENSION_REPORT_MODULE_ID_MAP = {
    "bolted": KEY_DISP_TENSION_BOLTED,
    "welded": KEY_DISP_TENSION_WELDED,
}

# design accepts any registry-resolvable slug unless restricted — reuse the
# same allowlist options() already serves data for.
TENSION_MEMBER_ALLOWED_SLUGS = frozenset(TENSION_REPORT_MODULE_ID_MAP.keys())


class TensionMemberViewSet(viewsets.ViewSet):
    """
    Generic ViewSet that routes to specific sub-module services based on URL slug.
    Supports guest mode and optional project_id saving for authenticated users.
    """
    permission_classes = [AllowAny]  # Allow both authenticated and guest users

    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/design')
    def design(self, request, submodule_slug=None):
        """
        POST /api/modules/tension-member/{submodule_slug}/design/
        Asynchronously runs calculation task.
        """
        ServiceClass = TensionMemberRegistry.get_service_by_slug_or_404(submodule_slug, TENSION_MEMBER_ALLOWED_SLUGS)
        return trigger_async_design('tension-member', submodule_slug, ServiceClass, request)

    @action(detail=False, methods=['post'], url_path='(?P<submodule_slug>[^/.]+)/report/generate-initial')
    def report_generate_initial(self, request, submodule_slug=None):
        """
        POST /api/modules/tension-member/{submodule_slug}/report/generate-initial/
        Asynchronously runs LaTeX report generation task.
        """
        # Note: trigger_async_report takes mapped data. We pass the slug normalization.
        # Since trigger_async_report checks the map, we should pass the normalized slug.
        return trigger_async_report('tension-member', submodule_slug, TENSION_REPORT_MODULE_ID_MAP, request)
    
    @action(detail=False, methods=['get'], url_path='(?P<submodule_slug>[^/.]+)/options')
    def options(self, request, submodule_slug=None):
        """
        GET /api/modules/tension-member/{submodule_slug}/options/
        
        Returns input options for the sub-module (e.g., section lists, materials)
        """
        slug = submodule_slug

        # Shared helpers
        def material_list():
            mats = catalog.rows("Material")
            if hasattr(request, "user") and request.user.is_authenticated:
                mats += list(CustomMaterials.objects.filter(user=request.user).values())
            mats.append({"id": -1, "Grade": "Custom"})
            return mats

        def bolt_diameters():
            return catalog.bolt_diameters()

        # The core's own list, shared by both tension modules (ends with Back to Back Channels).
        section_profiles = list(VALUES_SEC_PROFILE_2)
        bolt_type_list = ["Bearing Bolt", "Friction Grip Bolt"]

        try:
            if slug == 'bolted':
                data = {
                    'materialList': material_list(),
                    'connectorMaterialList': material_list(),
                    'sectionProfileList': section_profiles,
                    'angleList': catalog.designations("Angles"),
                    'channelList': catalog.designations("Channels"),
                    'boltDiameterList': bolt_diameters(),
                    'propertyClassList': property_classes(),
                    'thicknessList': plate_thicknesses(),
                    'boltTypeList': bolt_type_list,
                }
                return Response(
                    merge_user_sections_into_options(request, data),
                    status=status.HTTP_200_OK,
                )

            if slug == 'welded':
                data = {
                    'materialList': material_list(),
                    'connectorMaterialList': material_list(),
                    'sectionProfileList': section_profiles,
                    'angleList': catalog.designations("Angles"),
                    'channelList': catalog.designations("Channels"),
                    'thicknessList': plate_thicknesses(),
                }
                return Response(
                    merge_user_sections_into_options(request, data),
                    status=status.HTTP_200_OK,
                )

            return error_response('submodule_not_found', f'Sub-module {slug} not found', status.HTTP_404_NOT_FOUND)
        except Exception:
            return internal_error_response("Options for the tension member module")
    
